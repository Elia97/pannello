#!/usr/bin/env bash
# Senza terminale `astro dev` si stacca dal processo che lo lancia: si ferma con `astro dev stop`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
PORT="${PACK_TEST_PORT:-4398}"
SITE="${WORK}/site"
cleanup() {
  if [ -x "${SITE}/node_modules/.bin/astro" ]; then (cd "${SITE}" && ./node_modules/.bin/astro dev stop > /dev/null 2>&1) || true; fi
  rm -rf "${WORK}"
}
trap cleanup EXIT

fail() {
  echo "✗ $1" >&2
  exit 1
}

cd "${ROOT}"
echo "→ pnpm pack (prepack rifà dist/)"
TARBALL="$(pnpm pack --pack-destination "${WORK}" | tail -n 1)"
[ -f "${TARBALL}" ] || fail "pnpm pack non ha detto dove ha scritto il tarball: ${TARBALL}"

echo "→ i file che il pacchetto promette sono dentro il tarball"
ENTRIES="$(tar -tzf "${TARBALL}")"
for entry in index.js index.d.ts actions.js actions.d.ts access.js mail.js lists.js page.astro login.astro panel-layout.astro panel-field.astro panel-input.astro panel-item-actions.astro; do
  grep -qx "package/dist/${entry}" <<< "${ENTRIES}" || fail "manca dal tarball: dist/${entry}"
done
echo "✓ $(basename "${TARBALL}")"

cp -r "${ROOT}/test/fixture-site" "${SITE}"
cd "${SITE}"
ASTRO="$(node -p "require('${ROOT}/package.json').devDependencies.astro")"
cat > package.json << JSON
{
  "name": "pannello-fixture-site",
  "private": true,
  "type": "module",
  "dependencies": {
    "@astrojs/node": "^11.2.1",
    "@elia97/pannello": "file:${TARBALL}",
    "astro": "${ASTRO}"
  }
}
JSON
printf 'allowBuilds:\n  esbuild: true\n  sharp: true\n' > pnpm-workspace.yaml

echo "→ il sito di prova installa il tarball"
pnpm install --no-frozen-lockfile --silent > install.log 2>&1 || { cat install.log; fail "installazione del sito di prova"; }

echo "→ astro build"
./node_modules/.bin/astro build > build.log 2>&1 || { cat build.log; fail "astro build del sito di prova"; }
echo "✓ il sito si costruisce con il pannello"

echo "→ astro dev sulla porta ${PORT}, con l'accesso configurato e senza Brevo"
PANEL_SESSION_SECRET=pack-test-secret-of-at-least-32-characters \
  PANEL_ALLOWED_EMAILS=editor@example.com PANEL_EMAIL_FROM=panel@example.com \
  ./node_modules/.bin/astro dev --background --port "${PORT}" > dev.log 2>&1 || { cat dev.log; fail "astro dev"; }
URL="http://localhost:${PORT}/pannello"
for _ in $(seq 1 60); do
  curl -fsS --max-time 5 -o /dev/null "${URL}" 2> /dev/null && break
  sleep 1
done

PAGE="$(curl -fsS --max-time 10 "${URL}")" || { ./node_modules/.bin/astro dev logs; fail "GET /pannello"; }
grep -q 'name="content.title"' <<< "${PAGE}" || fail "la pagina non ha il campo del titolo"
grep -q 'noindex' <<< "${PAGE}" || fail "la pagina non porta noindex"
SHA="$(sed -n 's/.*name="sha" value="\([0-9a-f]*\)".*/\1/p' <<< "${PAGE}" | head -n 1)"
[ -n "${SHA}" ] || fail "la pagina non porta lo SHA del file"
echo "✓ GET /pannello da loopback mostra il modulo"

REMOTE=(-H 'x-forwarded-for: 203.0.113.7')
LOGIN="${URL}/accesso"
STATUS="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}' "${REMOTE[@]}" "${URL}")"
[ "${STATUS}" = "302 ${LOGIN}" ] || fail "da fuori senza sessione la pagina risponde ${STATUS}, non il rimando all'accesso"
echo "✓ da fuori, senza sessione, la pagina rimanda all'accesso"

LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.save" \
  --form-string section=hero --form-string "sha=${SHA}" \
  --form-string content.section=hero --form-string 'content.title=Saved title' \
  --form-string content.buttons.0.label=Contact --form-string content.buttons.0.url=/contact)"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "il salvataggio non rimanda all'esito: ${LOCATION}"; }
EXPECTED="$(printf 'section: hero\ntitle: Saved title # resta dopo il salvataggio\nbuttons:\n  - label: Contact\n    url: /contact')"
[ "$(cat src/content/hero.yml)" = "${EXPECTED}" ] || { cat src/content/hero.yml; fail "il file salvato non è quello atteso"; }
echo "✓ Salva riscrive solo la riga del titolo, con il commento"

grep -q 'name="email"' <<< "$(curl -fsS --max-time 10 "${REMOTE[@]}" "${LOGIN}")" || fail "la pagina d'accesso non chiede l'email"
request_link() {
  curl -sS --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}' "${REMOTE[@]}" "${LOGIN}?_action=panel.requestLink" \
    --form-string "email=$1"
}
ALLOWED="$(request_link Editor@Example.com)"
UNKNOWN="$(request_link stranger@example.com)"
[ "${ALLOWED}" = "303 ${LOGIN}?outcome=link-sent" ] || { ./node_modules/.bin/astro dev logs; fail "la richiesta del link risponde ${ALLOWED}"; }
[ "${UNKNOWN}" = "${ALLOWED}" ] || fail "un indirizzo non ammesso ha un'altra risposta: ${UNKNOWN}"
echo "✓ la richiesta del link risponde allo stesso modo per un indirizzo ammesso e per uno no"

LINK="$(./node_modules/.bin/astro dev logs | grep -o 'http://[^ ]*/pannello/accesso?link=[A-Za-z0-9._-]*' | tail -n 1)"
[ -n "${LINK}" ] || { ./node_modules/.bin/astro dev logs; fail "senza Brevo il link non è nel log di astro dev"; }
[ "$(./node_modules/.bin/astro dev logs | grep -c 'access link for')" = 1 ] || fail "il log ha un link anche per l'indirizzo non ammesso"
TOKEN="${LINK#*link=}"
grep -q 'name="link"' <<< "$(curl -fsS --max-time 10 "${REMOTE[@]}" "${LINK}")" || fail "il link non mostra il pulsante Entra"
echo "✓ il link apre la pagina con «Entra»"

HEADERS="$(curl -sS --max-time 10 -o /dev/null -D - "${REMOTE[@]}" "${LOGIN}?_action=panel.signIn" --form-string "link=${TOKEN}")"
COOKIE_LINE="$(grep -i '^set-cookie: pannello_sessione=' <<< "${HEADERS}" | tr -d '\r')"
[ -n "${COOKIE_LINE}" ] || { echo "${HEADERS}"; fail "Entra non apre la sessione"; }
for attribute in HttpOnly Secure 'SameSite=Lax' 'Path=/pannello' 'Max-Age='; do
  grep -qi "; ${attribute}" <<< "${COOKIE_LINE}" || fail "il cookie della sessione non ha ${attribute}: ${COOKIE_LINE}"
done
SESSION="$(sed -E 's/^[Ss]et-[Cc]ookie: (pannello_sessione=[^;]*).*/\1/' <<< "${COOKIE_LINE}")"
echo "✓ Entra apre la sessione in un cookie HttpOnly, Secure, con la sua scadenza"

PAGE="$(curl -fsS --max-time 10 "${REMOTE[@]}" -H "cookie: ${SESSION}" "${URL}")" || fail "con la sessione la pagina non risponde"
grep -q 'name="content.title"' <<< "${PAGE}" || fail "con la sessione la pagina non mostra il modulo"
grep -q '_action=panel.signOut' <<< "${PAGE}" || fail "con la sessione la pagina non ha Esci"
echo "✓ con la sessione la pagina mostra il modulo, anche da fuori"

BEFORE="$(cat src/content/hero.yml)"
curl -sS --max-time 10 -o /dev/null "${REMOTE[@]}" "${URL}?_action=panel.save" \
  --form-string section=hero --form-string "sha=$(git hash-object src/content/hero.yml)" \
  --form-string content.section=hero --form-string 'content.title=Intruder'
[ "$(cat src/content/hero.yml)" = "${BEFORE}" ] || fail "da fuori, senza sessione, Salva ha scritto il file"
echo "✓ da fuori, senza sessione, Salva non scrive"

OUT="$(curl -sS --max-time 10 -o /dev/null -D - "${REMOTE[@]}" -H "cookie: ${SESSION}" "${URL}?_action=panel.signOut" --form-string x=1)"
grep -qi '^location: /pannello/accesso?outcome=signed-out' <<< "${OUT}" || { echo "${OUT}"; fail "Esci non rimanda all'accesso"; }
grep -qi '^set-cookie: pannello_sessione=deleted' <<< "${OUT}" || { echo "${OUT}"; fail "Esci non cancella il cookie"; }
echo "✓ Esci cancella il cookie e rimanda all'accesso"
