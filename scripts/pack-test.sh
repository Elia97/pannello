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
for entry in index.js index.d.ts actions.js actions.d.ts lists.js page.astro panel-field.astro panel-input.astro panel-item-actions.astro; do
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

echo "→ astro dev sulla porta ${PORT}"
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

STATUS="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'x-forwarded-for: 203.0.113.7' "${URL}")"
[ "${STATUS}" = 403 ] || fail "con X-Forwarded-For la pagina risponde ${STATUS}, non 403"
echo "✓ con X-Forwarded-For risponde 403"

LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.save" \
  --form-string section=hero --form-string "sha=${SHA}" \
  --form-string content.section=hero --form-string 'content.title=Saved title' \
  --form-string content.buttons.0.label=Contact --form-string content.buttons.0.url=/contact)"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "il salvataggio non rimanda all'esito: ${LOCATION}"; }
EXPECTED="$(printf 'section: hero\ntitle: Saved title # resta dopo il salvataggio\nbuttons:\n  - label: Contact\n    url: /contact')"
[ "$(cat src/content/hero.yml)" = "${EXPECTED}" ] || { cat src/content/hero.yml; fail "il file salvato non è quello atteso"; }
echo "✓ Salva riscrive solo la riga del titolo, con il commento"
