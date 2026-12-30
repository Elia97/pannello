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
for entry in index.js index.d.ts actions.js actions.d.ts access.js mail.js busy.js lists.js preview.js upload.js body-photo.js status.js notices.js text-lines.js image.js image-src.js pdf.js pdf-src.js video.js video-src.js cloudinary.js cloudinary-send.js form-state.js form-values.js field-attributes.js list-items.js validation.js collections.js entries.js entry-document.js entry-list.js references.js reference-id.js unknown-fields.js save-contents.js map-fields.js schema-shapes.js unwrap.js records.js variants.js match-items.js control-errors.js language-fields.js upload-messages.js type-switch.js templates.js view.js github-branch.js github-entries.js theme.js signed-token.js connector.js connector-paths.js connector-client.js connector-grant.js connector-authorize.js connector-metadata.js connector-token.js connector-mcp.js connector-tools.js content-list.js content-read.js content-address.js content-patch.js content-save.js field-outline.js page.astro login.astro authorize.astro panel-card.astro panel-layout.astro panel-frame.astro panel-icon.astro panel-menu.astro panel-field.astro panel-control.astro panel-input.astro panel-help.astro panel-choices.astro panel-reference.astro panel-toggle.astro panel-image.astro panel-photo.astro panel-pdf.astro panel-video.astro panel-body-photo.astro panel-group.astro panel-list.astro panel-item.astro panel-union.astro panel-type.astro panel-add.astro panel-item-actions.astro panel-form.astro panel-entries.astro panel-languages.astro panel-remove.astro panel-mark.astro panel-notice.astro panel-status.astro panel-submit.astro panel-heading.astro panel-rows.astro panel-home.astro panel-preview.astro panel-canvas.astro panel-segments.astro canvas.astro canvas.js canvas-content.js canvas-document.js canvas-form.js canvas-marks.js canvas-page.js canvas-stage.js field-marks.js details.js; do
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
FIXTURE_SITE="http://localhost:$((PORT + 1))" ./node_modules/.bin/astro build > build.log 2>&1 || { cat build.log; fail "astro build del sito di prova"; }
echo "✓ il sito si costruisce con il pannello"

echo "→ i moduli del pannello, inviati sulla build con il ClientRouter in ogni pagina"
node "${ROOT}/scripts/form-submits.ts" "${SITE}" "$((PORT + 1))" || fail "con il ClientRouter un modulo del pannello non arriva in POST"

echo "→ il connettore per Claude sulla build, con un client finto"
node "${ROOT}/scripts/connector-flow.ts" "${SITE}" "$((PORT + 1))" || fail "il giro del connettore non arriva in fondo"

echo "→ astro dev sulla porta ${PORT}, con l'accesso e Cloudinary configurati e senza Brevo"
CLOUDINARY_URL=cloudinary://123:pack-test-secret@demo PANEL_SESSION_SECRET=pack-test-secret-of-at-least-32-characters \
  PANEL_ALLOWED_EMAILS=editor@example.com PANEL_EMAIL_FROM=panel@example.com \
  ./node_modules/.bin/astro dev --background --host --port "${PORT}" > dev.log 2>&1 || { cat dev.log; fail "astro dev"; }
URL="http://localhost:${PORT}/pannello"
for _ in $(seq 1 60); do
  curl -fsS --max-time 5 -o /dev/null "${URL}" 2> /dev/null && break
  sleep 1
done

HOME_PAGE="$(curl -fsS --max-time 10 "${URL}")" || { ./node_modules/.bin/astro dev logs; fail "GET /pannello"; }
grep -q 'Che cosa vuoi aggiornare?' <<< "${HOME_PAGE}" || fail "senza parametri la pagina non è l'ingresso"
grep -q 'href="/pannello?page=homepage&amp;section=hero&amp;lang=it"' <<< "${HOME_PAGE}" || fail "l'ingresso non porta alla prima sezione della pagina"
grep -qE '>Services</span>.*>1 voce</span>' <<< "$(tr -d '\n' <<< "${HOME_PAGE}")" || fail "l'ingresso non conta le voci della raccolta"
grep -qE 'aria-current="page"[^>]*>Inizio</a>' <<< "${HOME_PAGE}" || fail "nel menu Inizio non è la pagina corrente"
for path in /pannello/mcp /pannello/autorizza /.well-known/oauth-protected-resource /.well-known/oauth-authorization-server/pannello/mcp; do
  STATUS="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "http://localhost:${PORT}${path}")"
  [ "${STATUS}" = 404 ] || fail "senza PANEL_CONNECTOR_SECRET ${path} risponde ${STATUS}"
done
echo "✓ senza il suo segreto il connettore non c'è"
echo "✓ GET /pannello da loopback mostra l'ingresso, con le pagine e le raccolte"

PAGE="$(curl -fsS --max-time 10 "${URL}?page=homepage&section=hero&lang=it")" || { ./node_modules/.bin/astro dev logs; fail "GET della sezione"; }
grep -q 'name="content.title"' <<< "${PAGE}" || fail "la pagina non ha il campo del titolo"
grep -q 'noindex' <<< "${PAGE}" || fail "la pagina non porta noindex"
SHA="$(sed -n 's/.*name="sha" value="\([0-9a-f]*\)".*/\1/p' <<< "${PAGE}" | head -n 1)"
[ -n "${SHA}" ] || fail "la pagina non porta lo SHA del file"
grep -q 'data-panel-busy="save"' <<< "${PAGE}" || fail "Salva non ha lo stato di attesa"
grep -q 'data-panel-preview' <<< "${PAGE}" && fail "in locale la pagina offre l'anteprima di Vercel"
grep -q 'class="panel-save-bar"' <<< "${PAGE}" || fail "il modulo non ha la barra di Salva"
grep -q 'Sviluppo locale' <<< "${PAGE}" || fail "in locale la pagina non dice dove si salva"
echo "✓ la sezione mostra il modulo, con la barra di Salva"

grep -qE '<summary[^>]*>.*Contact</summary>' <<< "${PAGE}" || fail "il menu non raggruppa le sezioni per pagina"
grep -qE '<details[^>]* open[^>]*>\s*<summary[^>]*>.*Homepage</summary>' <<< "${PAGE}" || fail "il menu non apre la pagina della sezione corrente"
grep -qE 'id="panel-menu"[^>]* popover' <<< "${PAGE}" || fail "il menu non è un popover per il telefono"
grep -q 'popovertarget="panel-menu"' <<< "${PAGE}" || fail "la barra in alto non ha il pulsante del menu"
grep -q -- '--panel-site-accent: #12110f' <<< "${PAGE}" || fail "la pagina non porta l'accento di default"
grep -q 'href="/pannello?page=contact&amp;section=intro&amp;lang=it"' <<< "${PAGE}" || fail "il menu non porta alla sezione dell'altra pagina"
grep -q '>Inglese</a>' <<< "${PAGE}" || fail "la pagina non offre la lingua inglese"
EN="$(curl -fsS --max-time 10 "${URL}?page=homepage&section=hero&lang=en")" || fail "GET della sezione in inglese"
grep -q 'value="English title"' <<< "${EN}" || fail "in inglese il modulo non legge il file della cartella en/"
echo "✓ il menu raggruppa per pagina, e la lingua inglese legge il suo file"

grep -q 'name="content.photo.src"' <<< "${PAGE}" || fail "la pagina non ha il campo immagine"
grep -q 'type="file"' <<< "${PAGE}" || fail "il campo immagine non ha il caricamento"
grep -q 'name="content.photo.alt"' <<< "${PAGE}" || fail "il campo immagine non ha il testo alternativo"
SIGNED="$(curl -fsS --max-time 10 -H 'accept: application/json' "http://localhost:${PORT}/_actions/panel.signUpload" --form-string x=1)" \
  || fail "da loopback la firma del caricamento non risponde"
grep -q 'https://api.cloudinary.com/v1_1/demo/image/upload' <<< "${SIGNED}" || fail "la firma non porta l'indirizzo di Cloudinary: ${SIGNED}"
grep -q 'https://api.cloudinary.com/v1_1/demo/video/upload' <<< "$(curl -fsS --max-time 10 -H 'accept: application/json' \
  "http://localhost:${PORT}/_actions/panel.signUpload" --form-string kind=video)" || fail "la firma di un video non porta fra i video di Cloudinary"
INTRO="$(curl -fsS --max-time 10 "${URL}?page=contact&section=intro&lang=it")" || { ./node_modules/.bin/astro dev logs; fail "GET della sezione con il video"; }
grep -q 'data-upload="video"' <<< "${INTRO}" || fail "la sezione non ha il campo del video"
grep -q 'al massimo 100 MB' <<< "${INTRO}" || fail "il campo del video non dice il limite"
UNSIGNED="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'x-forwarded-for: 203.0.113.7' \
  "http://localhost:${PORT}/_actions/panel.signUpload" --form-string x=1)"
[ "${UNSIGNED}" = 403 ] || fail "da fuori, senza sessione, la firma risponde ${UNSIGNED}"
grep -q 'type="hidden" name="content.photo.src"' <<< "${PAGE}" || fail "l'indirizzo della foto non è un campo nascosto"
grep -qE '<span data-item-title[^>]*>1 · Contact</span>' <<< "${PAGE}" || fail "l'elemento della lista non ha il titolo in testa"
echo "✓ foto e video hanno il caricamento, e la firma risponde solo a chi può modificare"

INVALID="$(curl -sS --max-time 10 "${URL}?_action=panel.save" \
  --form-string page=homepage --form-string section=hero --form-string lang=en \
  --form-string "sha=$(git hash-object src/content/homepage/en/hero.yml)" \
  --form-string content.section=hero --form-string 'content.title=' \
  --form-string 'content.buttons.0.label=Kept label' --form-string content.buttons.0.url=/kept)"
grep -q 'Campo obbligatorio.' <<< "${INVALID}" || fail "un titolo vuoto non ha l'errore sul campo"
grep -q 'aria-invalid="true"' <<< "${INVALID}" || fail "il campo rifiutato non è segnato aria-invalid"
grep -q 'value="Kept label"' <<< "${INVALID}" || fail "dopo l'errore il modulo non tiene quanto scritto"
grep -q 'name="lang" value="en"' <<< "${INVALID}" || fail "dopo l'errore il modulo non resta nella sua lingua"
[ "$(cat src/content/homepage/en/hero.yml)" = "$(printf 'section: hero\ntitle: English title\nbuttons: []')" ] || fail "un modulo rifiutato ha scritto il file"
echo "✓ un errore dello schema sta sul campo, e il modulo tiene quanto scritto"

unreadable() {
  local file="$1" query="$2" action="$3" healthy page sent
  shift 3
  healthy="$(cat "${file}")"
  printf 'title: "Aperto\n' > "${file}"
  page="$(curl -sS --max-time 10 -w '%{http_code}' "${URL}?${query}&lang=it")"
  sent="$(curl -sS --max-time 10 "${URL}?_action=${action}&${query}&lang=it" --form-string lang=it --form-string sha=old --form-string 'content.title=Kept title' "$@")"
  [ "$(cat "${file}")" = 'title: "Aperto' ] || fail "Salva ha riscritto un file che non si legge: ${file}"
  printf '%s\n' "${healthy}" > "${file}"
  grep -q '200$' <<< "${page}" || { ./node_modules/.bin/astro dev logs; fail "la pagina di un file con lo YAML non valido risponde ${page: -3}"; }
  grep -q "Il file «${file}» non si legge" <<< "${page}" || fail "la pagina non dice quale file non si legge: ${file}"
  grep -qE 'id="panel-form"|data-panel-canvas-view' <<< "${page}" && fail "un file che non si legge ha il modulo, o l'anteprima: ${file}"
  grep -q "Il file «${file}» non si legge" <<< "${sent}" || fail "Salva non dice quale file non si legge: ${file}"
  grep -q 'Le modifiche non sono salvate' <<< "${sent}" || fail "Salva su un file che non si legge non dice che non ha salvato"
  grep -q 'value="Kept title"' <<< "${sent}" || fail "dopo Salva su un file che non si legge il modulo non tiene quanto scritto"
}
unreadable src/content/homepage/hero.yml 'page=homepage&section=hero' panel.save --form-string page=homepage --form-string section=hero --form-string content.section=hero
unreadable src/content/services/web.yml 'collection=services&entry=web' panel.saveEntry --form-string collection=services --form-string entry=web
echo "✓ un file con lo YAML non valido si apre con l'avviso, e Salva lo dice e tiene quanto scritto"

LIST="$(curl -fsS --max-time 10 "${URL}?collection=services")" || fail "GET dell'elenco dei servizi"
grep -qE '<h2 class="panel-menu-title"[^>]*>Raccolte</h2>' <<< "${LIST}" || fail "il menu non ha le raccolte"
grep -q 'href="/pannello?collection=services&amp;entry=web&amp;lang=it"' <<< "${LIST}" || fail "l'elenco non porta alla voce"
grep -qE '>Web design</span>' <<< "${LIST}" || fail "l'elenco non mostra il titolo della voce"
grep -qE '>Web design EN</span>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=services&lang=en")" || fail "l'elenco inglese non legge la cartella en/"
grep -qE '>Bozza</span>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=posts&lang=en")" || fail "l'elenco non segna la voce in bozza"
grep -qE '>Bozza</span>' <<< "${LIST}" && fail "l'elenco segna come bozza una voce che non lo è"
echo "✓ il menu ha le raccolte, e l'elenco mostra le voci della lingua, con le bozze"

WEB="$(curl -fsS --max-time 10 "${URL}?collection=services&entry=web&lang=it")" || { ./node_modules/.bin/astro dev logs; fail "GET della voce con il numero e l'indirizzo"; }
grep -q 'type="number" value="1" min="0" step="1"' <<< "${WEB}" || fail "la voce non ha il campo numerico con i limiti dello schema"
grep -q 'type="url" value="https://example.com"' <<< "${WEB}" || fail "la voce non ha il campo dell'indirizzo"
LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.saveEntry&collection=services&entry=web&lang=it" \
  --form-string collection=services --form-string entry=web --form-string lang=it \
  --form-string "sha=$(git hash-object src/content/services/web.yml)" \
  --form-string 'content.title=Web design' --form-string 'content.summary=Sites that load fast.' \
  --form-string content.order=2 --form-string content.website=https://example.com)"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "il salvataggio della voce con il numero non rimanda all'esito: ${LOCATION}"; }
grep -qx 'order: 2' src/content/services/web.yml || { cat src/content/services/web.yml; fail "il numero non è salvato come numero"; }
echo "✓ un numero e un indirizzo dello schema sono campi della voce, e il numero si salva come numero"

create_entry() {
  curl -sS --max-time 10 "$@" "${URL}?_action=panel.createEntry&collection=services&lang=it&new" \
    --form-string collection=services --form-string lang=it --form-string 'content.title=SEO'
}
LOCATION="$(create_entry -o /dev/null -w '%{redirect_url}' --form-string entry=seo)"
grep -q 'collection=services&entry=seo&lang=it&outcome=created' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "la voce nuova non rimanda alla voce: ${LOCATION}"; }
[ "$(cat src/content/services/seo.yml)" = 'title: SEO' ] || fail "la voce nuova non è nella lingua di default"
[ "$(cat src/content/services/en/seo.yml)" = 'title: SEO' ] || fail "la voce nuova non è in inglese"
TAKEN="$(create_entry --form-string entry=seo)"
grep -q 'Esiste già una voce con questo indirizzo' <<< "${TAKEN}" || fail "un indirizzo già usato non lo dice"
grep -q 'value="SEO"' <<< "${TAKEN}" || fail "con l'indirizzo già usato il modulo non tiene quanto scritto"
grep -q 'lettere minuscole' <<< "$(create_entry --form-string 'entry=Con Spazi')" || fail "un indirizzo non valido non lo dice"
[ ! -e 'src/content/services/con-spazi.yml' ] && [ ! -e 'src/content/services/Con Spazi.yml' ] || fail "un indirizzo non valido ha scritto un file"
echo "✓ la voce nuova nasce in tutte le lingue, e un indirizzo già usato o non valido si rifiuta sul campo"

OFFER="$(curl -fsS --max-time 10 "${URL}?collection=offers&entry=launch&lang=it" | tr -d '\n')" || { ./node_modules/.bin/astro dev logs; fail "GET della voce con i riferimenti"; }
grep -qE '<select[^>]* name="content.service"[^>]*>.*<option value="web" selected[^>]*>Web design</option>' <<< "${OFFER}" || fail "un riferimento non è una scelta con i titoli delle voci"
grep -qE 'name="content.extras.0" value="retired" checked[^>]*>\s*retired \(non c’è più\)' <<< "${OFFER}" || fail "un riferimento a una voce che non c'è più non si vede"
grep -qE '<option value="en/web" selected[^>]*>Web design EN</option>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=offers&entry=launch&lang=en")" || fail "in inglese il riferimento non propone le voci inglesi"
save_offer() {
  curl -sS --max-time 10 "${URL}?_action=panel.saveEntry&collection=offers&entry=launch&lang=it" \
    --form-string collection=offers --form-string entry=launch --form-string lang=it \
    --form-string "sha=$(git hash-object src/content/offers/launch.yml)" --form-string content.title=Lancio "$@"
}
BEFORE="$(cat src/content/offers/launch.yml)"
LOCATION="$(save_offer -o /dev/null -w '%{redirect_url}' --form-string content.service=web --form-string content.extras.0=retired --form-string content.extras.1=web)"
grep -q 'outcome=unchanged' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "salvare i riferimenti senza cambiare niente non lo dice: ${LOCATION}"; }
grep -qE 'id="content-service-error"[^>]*>Campo obbligatorio\.' <<< "$(save_offer --form-string content.service=)" || fail "un riferimento vuoto non ha l'errore sul campo"
grep -qE 'id="content-service-error"[^>]*>La voce «never» non c’è più' <<< "$(save_offer --form-string content.service=never)" || fail "un riferimento a una voce che non c'è non ha l'errore sul campo"
[ "$(cat src/content/offers/launch.yml)" = "${BEFORE}" ] || { cat src/content/offers/launch.yml; fail "un riferimento rifiutato, o salvato com'era, ha toccato il file"; }
LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.createEntry&collection=offers&lang=en&new" \
  --form-string collection=offers --form-string lang=en --form-string entry=spring --form-string content.title=Spring \
  --form-string content.service=en/web --form-string content.extras.0=en/web)"
grep -q 'outcome=created' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "la voce con i riferimenti non si crea: ${LOCATION}"; }
[ "$(cat src/content/offers/spring.yml)" = "$(printf 'title: Spring\nservice: web\nextras:\n  - web')" ] || { cat src/content/offers/spring.yml; fail "la voce nuova in italiano non cita le voci italiane"; }
[ "$(cat src/content/offers/en/spring.yml)" = "$(printf 'title: Spring\nservice: en/web\nextras:\n  - en/web')" ] || { cat src/content/offers/en/spring.yml; fail "la voce nuova in inglese non cita le voci inglesi"; }
echo "✓ un riferimento si sceglie fra le voci della lingua, e si rifiuta se vuoto o se la voce non c'è"

POST="$(curl -fsS --max-time 10 "${URL}?collection=posts&entry=hello&lang=en")" || fail "GET del post"
grep -q 'type="date"' <<< "${POST}" || fail "il post non ha il campo data"
grep -q 'role="switch"' <<< "${POST}" || fail "il post non ha il sì/no"
grep -qE 'type="checkbox" name="content.tags.[01]" value="guide"' <<< "${POST}" || fail "il post non ha la scelta multipla"
grep -qE 'type="checkbox" name="content.tags.[01]" value="news"[^>]*>\s*News item\s*</label>' <<< "$(tr -d '\n' <<< "${POST}")" || fail "una casella non mostra il nome della sua opzione"
grep -qE 'value="guide"[^>]*>\s*guide\s*</label>' <<< "$(tr -d '\n' <<< "${POST}")" || fail "un'opzione senza nome non mostra il valore del file"
grep -q 'name="body"' <<< "${POST}" || fail "il post non ha il corpo"
grep -qE '<button[^>]* data-body-photo-open' <<< "${POST}" || fail "accanto al corpo non c'è «Inserisci una foto»"
grep -qE '</form>\s*<dialog[^>]* data-body-photo' <<< "$(tr -d '\n' <<< "${POST}")" || fail "la finestra della foto non sta fuori dal modulo"
grep -qE 'name="body-photo.alt"[^>]* required' <<< "${POST}" || fail "la foto nel corpo non chiede il testo alternativo"
grep -q 'data-body-photo' <<< "${PAGE}" && fail "una sezione, che non ha un corpo, offre la foto nel testo"
LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.saveEntry&collection=posts&entry=hello&lang=en" \
  --form-string collection=posts --form-string entry=hello --form-string lang=en \
  --form-string "sha=$(git hash-object src/content/posts/en/hello.md)" \
  --form-string content.title=Hello --form-string content.pubDate=2026-02-01 --form-string content.comments=true --form-string content.draft=true --form-string content.tags.0=news --form-string content.tags.1=guide \
  --form-string "body=$(printf 'Changed paragraph.\r\nSecond line.')")"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "il salvataggio del post non rimanda all'esito: ${LOCATION}"; }
EXPECTED="$(printf -- '---\ntitle: Hello\npubDate: 2026-02-01\ndraft: true # until it is ready\ntags: [ news, guide ]\n---\n\nChanged paragraph.\nSecond line.')"
[ "$(cat src/content/posts/en/hello.md)" = "${EXPECTED}" ] || { cat src/content/posts/en/hello.md; fail "il post salvato non è quello atteso"; }
grep -q 'First paragraph.' src/content/posts/hello.md || fail "il salvataggio in inglese ha toccato il post italiano"
echo "✓ un post Markdown salva frontmatter e corpo, con il commento, e di un'opzione il valore e non il nome"

INTRO="$(curl -fsS --max-time 10 "${URL}?page=contact&section=intro&lang=it")" || fail "GET della sezione con i default"
checked() {
  grep -qE "<input[^>]* name=\"$1\"[^>]* value=\"$2\"[^>]* checked" <<< "$3"
}
checked content.featured true "${INTRO}" || fail "un sì/no con il default acceso, che nel file manca, si apre spento"
checked content.width narrow "${INTRO}" || fail "una scelta con un default, che nel file manca, si apre senza"
grep -qE 'type="radio" name="content.width" value="wide"[^>]*>\s*Full width\s*</label>' <<< "$(tr -d '\n' <<< "${INTRO}")" || fail "una scelta non mostra il nome della sua opzione"
checked content.links.__i__.newTab true "${INTRO}" || fail "l'elemento nuovo di una lista nasce senza i default"
NEW_POST="$(curl -fsS --max-time 10 "${URL}?collection=posts&lang=it&new")" || fail "GET della voce nuova"
checked content.comments true "${NEW_POST}" || fail "la voce nuova nasce senza i default"
BEFORE="$(git hash-object src/content/contact/intro.yml)"
LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.save&page=contact&section=intro&lang=it" \
  --form-string page=contact --form-string section=intro --form-string lang=it --form-string "sha=${BEFORE}" \
  --form-string content.section=intro --form-string content.headline.0=Parliamo --form-string 'content.headline.1=del progetto.' \
  --form-string $'content.body=Scrivici per un preventivo.\r\nRispondiamo in giornata.' \
  --form-string 'content.hours=Lun-Ven 9-13' --form-string content.featured=true --form-string content.width=narrow)"
grep -q 'outcome=unchanged' <<< "${LOCATION}" || fail "salvare i default senza cambiare niente non lo dice: ${LOCATION}"
[ "$(git hash-object src/content/contact/intro.yml)" = "${BEFORE}" ] || fail "salvare i default senza cambiare niente ha scritto il file"
echo "✓ il modulo si apre con i default dello schema, e salvarli com'erano, con un testo su più righe e una lista di una voce sola, non tocca il file"

FLAT_INTRO="$(tr -d '\n' <<< "${INTRO}")"
grep -qE '<legend[^>]*>Headline</legend>.*First line</label>.*name="content.headline.0"[^>]* value="Parliamo".*>2</label>.*name="content.headline.1"[^>]* value="del progetto."' <<< "${FLAT_INTRO}" \
  || fail "la sequenza fissa non ha un campo per posizione, con la sua etichetta"
grep -q 'data-list="content.headline"' <<< "${INTRO}" && fail "la sequenza fissa si può allungare"
save_intro() {
  curl -sS --max-time 10 "${URL}?_action=panel.save&page=contact&section=intro&lang=it" \
    --form-string page=contact --form-string section=intro --form-string lang=it --form-string "sha=${BEFORE}" \
    --form-string content.section=intro --form-string content.headline.0=Parliamo --form-string 'content.headline.1=di te.' \
    --form-string $'content.body=Scrivici per un preventivo.\r\nRispondiamo in giornata.' \
    --form-string content.featured=true --form-string content.width=narrow "$@"
}
grep -qE 'id="content-headline-1-error"[^>]*>Campo obbligatorio\.' <<< "$(save_intro --form-string content.headline.1= --form-string content.hours=Lun)" || fail "una posizione vuota non ha l'errore sul suo campo"
LOCATION="$(save_intro -o /dev/null -w '%{redirect_url}' --form-string 'content.hours=Lun-Ven 9-13')"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "la sequenza fissa non si salva: ${LOCATION}"; }
[ "$(sed -n '2,4p' src/content/contact/intro.yml)" = "$(printf 'headline:\n  - Parliamo\n  - "di te." # resta dopo il salvataggio')" ] || { cat src/content/contact/intro.yml; fail "la sequenza fissa salvata non è quella attesa"; }
echo "✓ una sequenza fissa ha un campo per posizione, e salvarla riscrive solo la riga cambiata"

grep -qE 'type="hidden" name="content.brochure".*Nessun PDF.*type="file" accept="application/pdf,.pdf".*Carica un PDF.*Solo PDF, al massimo 10 MB' <<< "${FLAT_INTRO}" \
  || fail "il campo PDF non ha il caricamento, con il limite detto prima"
grep -q 'allowed_formats' <<< "${SIGNED}" && grep -q 'pdf' <<< "${SIGNED}" && fail "la firma di una foto ammette un PDF"
grep -q 'use_filename' <<< "$(curl -fsS --max-time 10 -H 'accept: application/json' "http://localhost:${PORT}/_actions/panel.signUpload" --form-string kind=pdf)" \
  || fail "la firma di un PDF non tiene il nome del file"
BEFORE="$(git hash-object src/content/contact/intro.yml)"
grep -qE 'id="content-brochure-error"[^>]*>Serve un PDF' <<< "$(save_intro --form-string 'content.hours=Lun-Ven 9-13' --form-string content.brochure=/listino.docx)" \
  || fail "un indirizzo che non è un PDF non ha l'errore sul campo"
BROCHURE=https://res.cloudinary.com/demo/image/upload/v1/listino_a1b2c3.pdf
LOCATION="$(save_intro -o /dev/null -w '%{redirect_url}' --form-string 'content.hours=Lun-Ven 9-13' --form-string "content.brochure=${BROCHURE}")"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "il PDF non si salva: ${LOCATION}"; }
grep -qx "brochure: ${BROCHURE}" src/content/contact/intro.yml || { cat src/content/contact/intro.yml; fail "l'indirizzo del PDF non è nel file"; }
grep -qE "<a href=\"${BROCHURE}\"[^>]*>.*listino_a1b2c3.pdf</span>.*Togli il PDF" <<< "$(curl -fsS --max-time 10 "${URL}?page=contact&section=intro&lang=it" | tr -d '\n')" \
  || fail "il PDF salvato non ha il nome con il link, e «Togli il PDF»"
BEFORE="$(git hash-object src/content/contact/intro.yml)"
save_intro -o /dev/null --form-string 'content.hours=Lun-Ven 9-13' --form-string content.brochure=
grep -q brochure src/content/contact/intro.yml && fail "il PDF tolto resta nel file"
echo "✓ un PDF ha il suo caricamento, si salva con l'indirizzo, si riapre con il nome e si toglie"

grep -qE '<textarea[^>]* name="content.hours"[^>]*>Lun-Ven 9-13</textarea>.*id="content-hours-hint"[^>]*>Se sono più voci, scrivine una per riga\.' <<< "${FLAT_INTRO}" \
  || fail "un testo o una lista di testi non è un'area sola con il suo aiuto"
BEFORE="$(git hash-object src/content/contact/intro.yml)"
grep -qE 'id="content-hours-error"[^>]*>Campo obbligatorio\.' <<< "$(save_intro --form-string content.hours=)" || fail "un testo o una lista di testi vuoto non ha l'errore sul campo"
save_hours() {
  BEFORE="$(git hash-object src/content/contact/intro.yml)"
  LOCATION="$(save_intro -o /dev/null -w '%{redirect_url}' --form-string "content.hours=$1")"
  grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "un testo o una lista di testi non si salva: ${LOCATION}"; }
  [ "$(sed -n '/^hours/,$p' src/content/contact/intro.yml)" = "$2" ] || { cat src/content/contact/intro.yml; fail "un testo o una lista di testi salvato non è quello atteso"; }
}
save_hours 'Sempre aperti' 'hours: Sempre aperti'
save_hours $'Lun-Ven 9-13\r\n\r\nSab 9-12' "$(printf 'hours:\n  - Lun-Ven 9-13\n  - Sab 9-12')"
echo "✓ un testo o una lista di testi è un'area sola: una riga si salva come testo, più righe come lista"

grep -q 'data-action="/pannello/anteprima"' <<< "${PAGE}" || fail "la sezione con il componente non ha il canvas"
grep -q 'data-panel-canvas-view' <<< "$(curl -fsS --max-time 10 "${URL}?page=contact&section=intro&lang=it")" && fail "una sezione senza componente ha il canvas"
grep -qE 'site\.css|site-hero' <<< "${PAGE}" && fail "il CSS del sito è nella pagina del pannello"
canvas() {
  curl -sS --max-time 10 -w '%{http_code}' "$@" --form-string page=homepage --form-string section=hero --form-string content.section=hero
}
CANVAS="${URL}/anteprima"
SECTION="$(canvas "${CANVAS}/en" --form-string lang=en --form-string 'content.title=Canvas title')"
grep -q '200$' <<< "${SECTION}" || { ./node_modules/.bin/astro dev logs; fail "il canvas risponde ${SECTION}"; }
grep -qE '<h1[^>]*>Canvas title' <<< "${SECTION}" || fail "il canvas non rende il componente con i valori del modulo"
grep -q 'site.css' <<< "${SECTION}" || fail "il canvas non ha il CSS del sito"
grep -q 'data-locale="en"' <<< "${SECTION}" || fail "il canvas non rende nella lingua della sezione"
grep -q '"content.title":"Campo obbligatorio."}422$' <<< "$(canvas "${CANVAS}" --form-string lang=it --form-string content.title=)" || fail "un valore non valido non torna con l'errore del campo"
grep -q '403$' <<< "$(canvas "${CANVAS}" -H 'x-forwarded-for: 203.0.113.7' --form-string lang=it --form-string content.title=x)" || fail "da fuori, senza sessione, il canvas risponde"
[ "$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "${CANVAS}")" = 405 ] || fail "il canvas risponde a un GET"
ENTRY="$(curl -sS --max-time 10 "${CANVAS}" --form-string collection=posts --form-string entry=hello --form-string lang=it \
  --form-string content.title=Hello --form-string content.pubDate=2026-02-01 --form-string 'body=One **two**. ![A \[new\] lab](https://res.cloudinary.com/demo/image/upload/lab.jpg)')"
grep -q '<p>One <strong>two</strong>. <img src="https://res.cloudinary.com/demo/image/upload/lab.jpg" alt="A \[new\] lab"></p>' <<< "${ENTRY}" || fail "il canvas non trasforma il Markdown della voce, con la sua foto"
grep -rlE 'site-hero' dist/server | grep -q . || fail "la build non ha il CSS del sito per il canvas"
grep -oE '"route":"/pannello","[^}]*"styles":\[[^]]*' -r dist/server | grep -q 'site-hero' && fail "nella build il CSS del sito è nella pagina del pannello"
grep -rqE '\.panel-canvas-frame\{[^}]*overflow:clip' dist || fail "il riquadro del canvas può scorrere: un clic su un testo decentrato lo sposta"
echo "✓ il canvas rende sezioni e voci con il CSS del sito, solo a chi può modificare, e il pannello resta senza"

BANNER="$(curl -fsS --max-time 10 "${URL}?page=contact&section=banner&lang=en")" || { ./node_modules/.bin/astro dev logs; fail "GET della sezione con un file solo"; }
grep -q 'class="panel-languages"' <<< "${BANNER}" && fail "una sezione con un file solo fa scegliere la lingua"
grep -qE '<h1[^>]*>Banner</h1>' <<< "${BANNER}" || fail "il titolo di una sezione con un file solo nomina una lingua"
grep -q 'class="panel-languages"' <<< "${PAGE}" || fail "una sezione con un file per lingua non fa più scegliere la lingua"
grep -qE 'class="panel-group-fields panel-translated".*>Italiano</label>.*name="content.title.it"[^>]* value="Vieni a trovarci".*>Inglese</label>.*name="content.title.en"[^>]* value="Come and see us"' <<< "$(tr -d '\n' <<< "${BANNER}")" \
  || fail "un testo tradotto non ha i due campi affiancati, con il nome della lingua"
grep -qE '<span data-item-title[^>]*>1 · Sala</span>' <<< "${BANNER}" || fail "l'elemento con il titolo tradotto non lo porta in testa"
grep -qE '<span data-item-title[^>]*>1 · Aperto la sera</span>' <<< "${BANNER}" || fail "l'elemento che è un testo tradotto non lo porta in testa"
grep -qE 'name="panel-canvas-language" value="/pannello/anteprima/en" checked' <<< "${BANNER}" || fail "l'anteprima non parte dalla lingua in cui si naviga"
grep -q 'name="panel-canvas-language"' <<< "${PAGE}" && fail "una sezione con un file per lingua fa scegliere la lingua dell'anteprima"
save_banner() {
  curl -sS --max-time 10 "$@" --form-string page=contact --form-string section=banner --form-string lang=en \
    --form-string content.section=banner --form-string 'content.title.it=Vieni a trovarci' --form-string content.url=/contatti \
    --form-string content.rooms.0.size=40 --form-string content.rooms.0.name.it=Sala --form-string content.rooms.0.name.en=Hall \
    --form-string 'content.notes.0.it=Aperto la sera' --form-string 'content.notes.0.en=Open in the evening'
}
BEFORE="$(cat src/content/contact/banner.yml)"
for title in 'Come and see us' 'Visit us'; do
  LOCATION="$(save_banner -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.save&page=contact&section=banner&lang=en" \
    --form-string "sha=$(git hash-object src/content/contact/banner.yml)" --form-string "content.title.en=${title}")"
  OUTCOME="$([ "${title}" = 'Visit us' ] && echo saved || echo unchanged)"
  grep -q "lang=en&outcome=${OUTCOME}" <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "la sezione con un file solo non si salva: ${LOCATION}"; }
done
[ "$(cat src/content/contact/banner.yml)" = "${BEFORE/Come and see us/Visit us}" ] || { cat src/content/contact/banner.yml; fail "il file unico salvato non è quello atteso"; }
[ ! -e src/content/contact/en/banner.yml ] || fail "una sezione con un file solo ha scritto nella cartella en/"
for lang in it en; do
  SHOWN="$(save_banner "${URL}/anteprima$([ "${lang}" = it ] || echo "/${lang}")" --form-string 'content.title.en=Visit us')"
  grep -qE ">$([ "${lang}" = it ] && echo 'Vieni a trovarci' || echo 'Visit us')" <<< "${SHOWN}" || fail "l'anteprima di un file solo non rende in ${lang}"
done
echo "✓ una sezione con un file solo ha i testi in ogni lingua nello stesso modulo, e l'anteprima nella lingua scelta"

STORY_FILE=src/content/stories/launch.yml
VIDEO=https://res.cloudinary.com/demo/video/upload/dog.mp4
STORY="$(curl -fsS --max-time 10 "${URL}?collection=stories&entry=launch&lang=it" | tr -d '\n')" || { ./node_modules/.bin/astro dev logs; fail "GET della voce con i blocchi"; }
for head in '1 · Opening · Launch day' '2 · Gallery' '3 · text · A folded text that' '1 · Photo · The first one' '2 · Video · A dog'; do
  grep -q "<span data-item-title[^>]*>${head}" <<< "${STORY}" || fail "in testa a un blocco non c'è «${head}»"
done
grep -qE 'name="content.blocks.2.stats.0.value"[^>]* value="42"' <<< "${STORY}" || fail "una lista di oggetti con il solo campo value si apre senza il suo valore"
grep -qE '<select[^>]* data-add-type[^>]*>\s*<option value="hero"[^>]*>Opening</option>\s*<option value="text"[^>]*>text</option>\s*<option value="gallery"[^>]*>Gallery</option>' <<< "${STORY}" || fail "accanto ad Aggiungi non c'è il menu con i nomi dei tipi"
checked content.blocks.__i__.wide true "${STORY}" || fail "un blocco nuovo nasce senza i default del suo tipo"
[ "$(grep -oE '<template data-type="(hero|text|gallery)"' <<< "${STORY}" | sort | uniq -c | awk '{print $1}' | sort -u)" = 1 ] || fail "la lista dei blocchi non ha un modello solo per tipo"
grep -qE '<select[^>]* name="content.cover.kind"[^>]*>\s*<option value="" selected[^>]*>Nessuno</option>.*<div[^>]* data-type-fields[^>]*>\s*</div>\s*<template data-type="photo"' <<< "${STORY}" || fail "un campo facoltativo a più tipi, vuoto, non offre «Nessuno» e i modelli dei tipi"
story() {
  curl -sS --max-time 10 "$@" --form-string collection=stories --form-string entry=launch --form-string lang=it --form-string content.title=Launch
}
save_story() {
  story -o "${WORK}/story.html" -w '%{redirect_url}' "${URL}?_action=panel.saveEntry&collection=stories&entry=launch&lang=it" --form-string "sha=$(git hash-object "${STORY_FILE}")" "$@"
}
HERO=(--form-string content.blocks.0.type=hero --form-string 'content.blocks.0.heading=Launch day' --form-string content.blocks.0.intro= --form-string content.blocks.0.wide=true)
photo() { printf '%s\n' --form-string "$1.kind=photo" --form-string "$1.src=$2" --form-string "$1.alt=$3"; }
video() { printf '%s\n' --form-string "$1.kind=video" --form-string "$1.src=${VIDEO}" --form-string "$1.title=$2"; }
BODY='A folded text that goes on for a while, so that in the file it takes more than one line.'
mapfile -t ITEMS < <(photo content.blocks.1.items.0 /one.jpg 'The first one'; video content.blocks.1.items.1 'A dog')
UNCHANGED=("${HERO[@]}" --form-string content.blocks.1.type=gallery "${ITEMS[@]}" --form-string content.blocks.2.type=text --form-string "content.blocks.2.body=${BODY}" --form-string content.blocks.2.stats.0.value=42)
BEFORE="$(git hash-object "${STORY_FILE}")"
LOCATION="$(save_story --form-string content.cover.kind= "${UNCHANGED[@]}")"
grep -q 'outcome=unchanged' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "salvare i blocchi senza cambiare niente non lo dice: ${LOCATION}"; }
[ "$(git hash-object "${STORY_FILE}")" = "${BEFORE}" ] || fail "salvare i blocchi senza cambiare niente ha scritto il file"
echo "✓ una voce con blocchi di tipo diverso si apre con i loro nomi, e salvata com'era resta identica"

save_story "${UNCHANGED[@]}" --form-string content.blocks.3.type=hero --form-string content.blocks.3.heading=Two > /dev/null
grep -qE 'id="content-blocks-error"[^>]*>Exactly one opening\.' "${WORK}/story.html" || fail "l'errore dell'intera lista non si legge sulla lista"
save_story "${UNCHANGED[@]}" --form-string content.blocks.1.items.0.alt= --form-string content.blocks.3.type=quote > /dev/null
grep -qE 'id="content-blocks-1-items-0-alt-error"[^>]*>Campo obbligatorio\.' "${WORK}/story.html" || fail "l'errore non cade sul campo del blocco che lo ha"
tr -d '\n' < "${WORK}/story.html" | grep -qE '>4 · quote</span>.*Sul sito questo tipo non c’è più.*type="hidden" name="content.blocks.3.type" value="quote"' || fail "un blocco di un tipo che non c'è più sparisce invece di dirlo"
save_story "${UNCHANGED[@]}" --form-string content.cover.kind=video --form-string "content.cover.src=${VIDEO}" > /dev/null
grep -qE 'id="content-cover-title-error"[^>]*>Campo obbligatorio\.' "${WORK}/story.html" || fail "l'errore di un campo a più tipi non cade sul campo del tipo scelto"
[ "$(git hash-object "${STORY_FILE}")" = "${BEFORE}" ] || fail "un modulo di blocchi rifiutato ha scritto il file"
echo "✓ l'errore di un blocco sta sul suo campo, quello della lista sulla lista, e un tipo che non c'è più si vede"

mapfile -t ITEMS < <(video content.blocks.0.items.0 'A dog'; photo content.blocks.0.items.1 /two.jpg Second; photo content.blocks.0.items.2 /one.jpg 'The first one')
mapfile -t COVER < <(photo content.cover /cover.jpg Cover)
LOCATION="$(save_story "${COVER[@]}" --form-string content.cover.title=ignored --form-string content.blocks.0.type=gallery "${ITEMS[@]}" \
  --form-string content.blocks.1.type=hero --form-string 'content.blocks.1.heading=Launch day' --form-string content.blocks.1.intro= --form-string content.blocks.1.wide=true \
  --form-string content.blocks.2.type=text --form-string content.blocks.2.body=New --form-string content.blocks.2.heading=ignored \
  --form-string content.blocks.2.stats.0.value=43 --form-string content.blocks.2.stats.1.value=7)"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "i blocchi cambiati non si salvano: ${LOCATION}"; }
EXPECTED="$(cat << YAML
title: Launch
blocks:
  - type: gallery
    items:
      - src: ${VIDEO}
        kind: video
        title: A dog
      - kind: photo
        src: /two.jpg
        alt: Second
      - kind: photo
        src: /one.jpg
        alt: The first one
  - type: hero
    heading: "Launch day" # resta dopo il salvataggio
    intro: ''
  - type: text
    body: >-
      New
    stats:
      - value: '43' # resta dopo il salvataggio
      - value: "7"
cover:
  kind: photo
  src: /cover.jpg
  alt: Cover
YAML
)"
[ "$(cat "${STORY_FILE}")" = "${EXPECTED}" ] || { diff <(echo "${EXPECTED}") "${STORY_FILE}"; fail "i blocchi spostati, aggiunti e tolti non sono quelli attesi"; }
grep -qE '<option value="photo" selected[^>]*>Photo</option>.*<div[^>]* data-type-fields="photo"[^>]*>.*name="content.cover.src" value="/cover.jpg".*<template data-type="photo"[^>]*>\s*</template>\s*<template data-type="video"[^>]*>\s*<p[^>]*>Upright videos only</p>' \
  <<< "$(curl -fsS --max-time 10 "${URL}?collection=stories&entry=launch&lang=it" | tr -d '\n')" || fail "il campo a più tipi non si riapre con i campi del tipo scelto, e l'altro nel suo modello"
mapfile -t COVER < <(video content.cover 'The launch')
save_story "${COVER[@]}" "${HERO[@]}" > /dev/null
[ "$(sed -n '/^cover/,$p' "${STORY_FILE}")" = "$(printf 'cover:\n  kind: video\n  src: %s\n  title: The launch' "${VIDEO}")" ] || { cat "${STORY_FILE}"; fail "cambiato il tipo, nel file restano campi dell'altro"; }
save_story --form-string content.cover.kind= "${HERO[@]}" > /dev/null
grep -q cover "${STORY_FILE}" && fail "un campo a più tipi riportato a «Nessuno» resta nel file"
echo "✓ blocchi e media aggiunti, spostati e tolti si salvano con i soli campi del loro tipo"

printf 'title: Launch\nblocks:\n  - type: picture\n    media: { kind: photo, src: /stand.jpg, alt: The stand }\n  - type: picture\n    media: { kind: video, src: %s, title: A dog }\n' "${VIDEO}" > "${STORY_FILE}"
PICTURES="$(curl -fsS --max-time 10 "${URL}?collection=stories&entry=launch&lang=it" | tr -d '\n')"
for head in '1 · Picture · The stand' '2 · Picture · A dog'; do
  grep -q "<span data-item-title[^>]*>${head}</span>" <<< "${PICTURES}" || fail "in testa a un blocco non c'è il testo che sta dentro, «${head}»"
done
grep -q 'data-title="media.kind" data-type-name="Picture"' <<< "${PICTURES}" || fail "un blocco non dice allo script dove sta il testo della sua testa"
grep -qE '<template data-type="photo" data-title="alt"[^>]*>.*<template data-type="video" data-title="title"' <<< "${PICTURES}" || fail "il modello di un tipo non dice quale testo va in testa"
echo "✓ un blocco con la sola foto porta in testa il suo testo alternativo"

printf 'title: Launch\ncover:\n  src: /cover.jpg\nblocks:\n  - heading: No type\n' > "${STORY_FILE}"
UNTYPED="$(curl -fsS --max-time 10 "${URL}?collection=stories&entry=launch&lang=it" | tr -d '\n')"
grep -qE 'name="content.cover.kind"[^>]*>.*<option value="\?" selected' <<< "${UNTYPED}" || fail "un campo rimasto senza il suo tipo si apre come vuoto, e salvando sparisce"
grep -q 'type="hidden" name="content.blocks.0.type" value="?"' <<< "${UNTYPED}" || fail "un blocco rimasto senza il suo tipo sparisce salvando"
echo "✓ un contenuto rimasto senza il suo tipo resta nel modulo"

SHOWN="$(story "${URL}/anteprima" "${UNCHANGED[@]}" --form-string content.blocks.3.type=gallery --form-string content.blocks.3.items.0.kind=photo --form-string content.blocks.3.items.0.src=/two.jpg --form-string content.blocks.3.items.0.alt=Second | tr -d '\n')"
grep -qE '<section class="hero"[^>]*>.*<h1[^>]*>Launch day.*<section class="gallery".*A dog.*<section class="text".*<section class="gallery".*Second' <<< "${SHOWN}" || { ./node_modules/.bin/astro dev logs; fail "l'anteprima non rende i blocchi nel loro ordine"; }
grep -q '"content.blocks.1.items.0.alt":"Campo obbligatorio."' <<< "$(story "${URL}/anteprima" "${UNCHANGED[@]}" --form-string content.blocks.1.items.0.alt=)" || fail "l'anteprima non dice quale campo di un blocco aspetta"
echo "✓ l'anteprima rende i blocchi nel loro ordine, e dice quale campo aspetta"

for lang in it en; do
  grep -qE '>Sala grande</span>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=places&lang=${lang}")" || fail "la raccolta con un file solo non mostra il titolo nella lingua di default (${lang})"
done
grep -qE '<option value="hall"[^>]*>Sala grande</option>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=posts&entry=hello&lang=en")" || fail "una voce inglese non cita senza lingua la raccolta con un file solo"
place() {
  curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.$1Entry&collection=places&lang=en$2" \
    --form-string collection=places --form-string entry=inn --form-string lang=en "${@:3}"
}
LOCATION="$(place create '&new' --form-string content.title.it=Locanda --form-string content.title.en=Inn --form-string content.service=web)"
grep -q 'collection=places&entry=inn&lang=en&outcome=created' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "la voce con un file solo non si crea: ${LOCATION}"; }
[ "$(cat src/content/places/inn.yml)" = "$(printf 'title:\n  it: Locanda\n  en: Inn\nservice: web')" ] || { cat src/content/places/inn.yml; fail "la voce con un file solo non è quella attesa"; }
[ ! -e src/content/places/en ] || fail "la raccolta con un file solo ha scritto nella cartella en/"
LOCATION="$(place remove '&entry=inn' --form-string "sha=$(git hash-object src/content/places/inn.yml)")"
grep -q 'outcome=removed' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "la voce con un file solo non si toglie: ${LOCATION}"; }
[ ! -e src/content/places/inn.yml ] && [ -e src/content/places/hall.yml ] || fail "togliere la voce con un file solo ha toccato altro"
echo "✓ una raccolta con un file solo si elenca, si crea, si cita e si toglie senza cartelle per lingua"

grep -qE '>Comune di Danta</span>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=partners&lang=it")" || fail "l'elenco non mostra il campo di titleField"
grep -qE '<option value="town"[^>]*>Comune di Danta</option>' <<< "$(curl -fsS --max-time 10 "${URL}?collection=places&entry=hall&lang=it")" || fail "un riferimento non mostra il campo di titleField"
grep -qE '<h1[^>]*>[^<]*Comune di Danta' <<< "$(curl -fsS --max-time 10 "${URL}?collection=partners&entry=town&lang=it")" || fail "la testata della voce non mostra il campo di titleField"
echo "✓ una raccolta senza title si elenca, si cita e si apre con il campo di titleField"

CONFIRM="$(curl -fsS --max-time 10 "${URL}?collection=services&entry=seo&lang=it&remove")" || fail "GET della conferma"
grep -q 'Togliere «SEO»?' <<< "${CONFIRM}" || fail "la conferma non nomina la voce"
remove_entry() {
  curl -sS --max-time 10 "$@" "${URL}?_action=panel.removeEntry&collection=services&entry=seo&lang=it" \
    --form-string collection=services --form-string entry=seo --form-string lang=it
}
grep -q 'non è stata tolta' <<< "$(remove_entry --form-string sha=0000)" || fail "togliere una versione superata non lo dice"
[ -e src/content/services/seo.yml ] || fail "togliere una versione superata ha tolto il file"
LOCATION="$(remove_entry -o /dev/null -w '%{redirect_url}' --form-string "sha=$(git hash-object src/content/services/seo.yml)")"
grep -q 'collection=services&lang=it&outcome=removed' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "togliere non rimanda all'elenco: ${LOCATION}"; }
[ ! -e src/content/services/seo.yml ] && [ ! -e src/content/services/en/seo.yml ] || fail "la voce non è stata tolta da tutte le lingue"
echo "✓ togliere chiede conferma, rifiuta una versione superata e toglie la voce da tutte le lingue"

for query in 'entry=seo&lang=it' 'entry=seo&lang=it&remove' 'entry=never&lang=it'; do
  STATUS="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}' "${URL}?collection=services&${query}")"
  [ "${STATUS}" = "303 ${URL}?collection=services&lang=it&outcome=missing" ] || fail "una voce che non c'è (${query}) risponde ${STATUS}"
done
GONE="$(curl -fsS --max-time 10 "${URL}?collection=services&lang=it&outcome=missing")" || fail "GET dell'elenco dopo una voce che non c'è"
grep -q 'La voce non c’è più.' <<< "${GONE}" || fail "l'elenco non dice che la voce non c'è più"
STATUS="$(remove_entry -o /dev/null -w '%{redirect_url}' --form-string sha=0000)"
grep -q 'outcome=missing' <<< "${STATUS}" || fail "togliere una voce già tolta non rimanda all'elenco: ${STATUS}"
GONE="$(curl -sS --max-time 10 -w '%{http_code}' "${URL}?_action=panel.saveEntry&collection=services&entry=seo&lang=it" \
  --form-string collection=services --form-string entry=seo --form-string lang=it --form-string sha=0000 \
  --form-string 'content.title=Written meanwhile')"
grep -q '404$' <<< "${GONE}" || fail "salvare una voce già tolta non risponde 404"
grep -q 'le modifiche non sono salvate' <<< "${GONE}" || fail "salvare una voce già tolta non lo dice"
grep -q 'value="Written meanwhile"' <<< "${GONE}" || fail "salvando una voce già tolta il modulo non tiene quanto scritto"
[ ! -e src/content/services/seo.yml ] || fail "salvare una voce già tolta l'ha scritta di nuovo"
echo "✓ una voce che non c'è più porta all'elenco, e salvarla tiene quanto scritto"

REMOTE=(-H 'x-forwarded-for: 203.0.113.7')
LOGIN="${URL}/accesso"
STATUS="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}' "${REMOTE[@]}" "${URL}")"
[ "${STATUS}" = "302 ${LOGIN}" ] || fail "da fuori senza sessione la pagina risponde ${STATUS}, non il rimando all'accesso"
echo "✓ da fuori, senza sessione, la pagina rimanda all'accesso"

LAN="$(node -p "Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address ?? ''")"
[ -n "${LAN}" ] || fail "la macchina non ha un indirizzo di rete per provare chi arriva da fuori"
SPOOFED=(-sS --max-time 10 -o /dev/null -w '%{http_code}' -H "host: localhost:${PORT}")
STATUS="$(curl "${SPOOFED[@]}" "http://${LAN}:${PORT}/pannello")"
[ "${STATUS}" = 302 ] || fail "dalla rete, con Host: localhost e senza sessione, la pagina risponde ${STATUS}"
STATUS="$(curl "${SPOOFED[@]}" "http://${LAN}:${PORT}/_actions/panel.signUpload" --form-string x=1)"
[ "${STATUS}" = 403 ] || fail "dalla rete, con Host: localhost e senza sessione, la firma risponde ${STATUS}"
echo "✓ con --host chi arriva dalla rete non entra dicendo Host: localhost"

LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.save" \
  --form-string page=homepage --form-string section=hero --form-string lang=it --form-string "sha=${SHA}" \
  --form-string content.section=hero --form-string 'content.title=Saved title' \
  --form-string content.buttons.0.label=Contact --form-string content.buttons.0.url=/contact)"
grep -q 'outcome=saved' <<< "${LOCATION}" || { ./node_modules/.bin/astro dev logs; fail "il salvataggio non rimanda all'esito: ${LOCATION}"; }
EXPECTED="$(printf 'section: hero\ntitle: Saved title # resta dopo il salvataggio\nbuttons:\n  - label: Contact\n    url: /contact')"
[ "$(cat src/content/homepage/hero.yml)" = "${EXPECTED}" ] || { cat src/content/homepage/hero.yml; fail "il file salvato non è quello atteso"; }
echo "✓ Salva riscrive solo la riga del titolo, con il commento"

STALE="$(curl -sS --max-time 10 "${URL}?_action=panel.save" \
  --form-string page=homepage --form-string section=hero --form-string lang=it --form-string "sha=${SHA}" \
  --form-string content.section=hero --form-string 'content.title=Mine after all' \
  --form-string content.buttons.0.label=Contact --form-string content.buttons.0.url=/contact)"
CURRENT="$(git hash-object src/content/homepage/hero.yml)"
grep -q 'Il contenuto è cambiato' <<< "${STALE}" || fail "un salvataggio su una versione superata non lo dice"
grep -q 'value="Mine after all"' <<< "${STALE}" || fail "dopo il conflitto il modulo non tiene quanto scritto"
grep -q "name=\"sha\" value=\"${CURRENT}\"" <<< "${STALE}" || fail "dopo il conflitto il modulo non prende la versione attuale"
grep -q 'Ricarica la versione attuale' <<< "${STALE}" || fail "dopo il conflitto la pagina non offre di ricaricare"
grep -q 'form="panel-form"' <<< "${STALE}" || fail "dopo il conflitto la pagina non offre Salva in cima"
grep -q 'panel-notice--error' <<< "${STALE}" || fail "il conflitto non è nel riquadro degli errori"
grep -q 'title: Saved title' src/content/homepage/hero.yml || fail "il salvataggio superato ha scritto il file"
LOCATION="$(curl -sS --max-time 10 -o /dev/null -w '%{redirect_url}' "${URL}?_action=panel.save" \
  --form-string page=homepage --form-string section=hero --form-string lang=it --form-string "sha=${CURRENT}" \
  --form-string content.section=hero --form-string 'content.title=Mine after all' \
  --form-string content.buttons.0.label=Contact --form-string content.buttons.0.url=/contact)"
grep -q 'outcome=saved' <<< "${LOCATION}" || fail "dopo il conflitto il secondo Salva non scrive: ${LOCATION}"
grep -q 'title: Mine after all # resta dopo il salvataggio' src/content/homepage/hero.yml || fail "il secondo Salva non ha sostituito la versione attuale"
echo "✓ su una versione superata il modulo tiene quanto scritto, e il secondo Salva sostituisce"

grep -q 'name="email"' <<< "$(curl -fsS --max-time 10 "${REMOTE[@]}" "${LOGIN}")" || fail "la pagina d'accesso non chiede l'email"
request_link() {
  curl -sS --max-time 10 -w '%{http_code}' "${REMOTE[@]}" "${LOGIN}?_action=panel.requestLink" \
    --form-string "email=$1" | sed "s/$1/ADDRESS/g"
}
ALLOWED="$(request_link Editor@Example.com)"
UNKNOWN="$(request_link stranger@example.com)"
grep -q 'Il link è in arrivo' <<< "${ALLOWED}" || { ./node_modules/.bin/astro dev logs; fail "la richiesta del link risponde ${ALLOWED}"; }
grep -q '200$' <<< "${ALLOWED}" || fail "la richiesta del link non risponde 200"
[ "${UNKNOWN}" = "${ALLOWED}" ] || { diff <(echo "${ALLOWED}") <(echo "${UNKNOWN}"); fail "un indirizzo non ammesso ha un'altra risposta"; }
grep -q 'value="ADDRESS"' <<< "${ALLOWED}" || fail "dopo la richiesta il campo non tiene l'indirizzo"
grep -q 'Scrivi un indirizzo email' <<< "$(request_link editor@example)" || fail "un indirizzo scritto male non ha l'errore sul campo"
echo "✓ la richiesta del link risponde allo stesso modo per un indirizzo ammesso e per uno no"

LINK="$(./node_modules/.bin/astro dev logs | grep -o 'http://[^ ]*/pannello/accesso?link=[A-Za-z0-9._-]*' | tail -n 1)"
[ -n "${LINK}" ] || { ./node_modules/.bin/astro dev logs; fail "senza Brevo il link non è nel log di astro dev"; }
[ "$(./node_modules/.bin/astro dev logs | grep -c 'access link for')" = 1 ] || fail "il log ha un link anche per l'indirizzo non ammesso"
TOKEN="${LINK#*link=}"
grep -q 'name="link"' <<< "$(curl -fsS --max-time 10 "${REMOTE[@]}" "${LINK}")" || fail "il link non mostra il pulsante Entra"
echo "✓ il link apre la pagina con «Entra»"

for i in 1 2 3 4 5; do request_link Editor@Example.com > "${WORK}/link-${i}" & done
wait
for i in 1 2 3 4 5; do [ "$(cat "${WORK}/link-${i}")" = "${ALLOWED}" ] || fail "la richiesta $((i + 1)) del link ha un'altra risposta"; done
[ "$(./node_modules/.bin/astro dev logs | grep -c 'access link for')" = 5 ] || fail "alla sesta richiesta i link nel log non sono 5"
[ "$(./node_modules/.bin/astro dev logs | grep -c 'link limit reached')" = 1 ] || fail "il log non dice che il limite è raggiunto"
echo "✓ dopo 5 link la mail non parte più, con la stessa risposta"

COOKIES="${WORK}/cookies.txt"
HEADERS="$(curl -sS --max-time 10 -o /dev/null -D - -c "${COOKIES}" "${REMOTE[@]}" "${LOGIN}?_action=panel.signIn" --form-string "link=${TOKEN}")"
COOKIE_LINE="$(grep -i '^set-cookie: pannello_sessione=' <<< "${HEADERS}" | tr -d '\r')"
[ -n "${COOKIE_LINE}" ] || { echo "${HEADERS}"; fail "Entra non apre la sessione"; }
for attribute in HttpOnly Secure 'SameSite=Lax' 'Path=/;' 'Max-Age='; do
  grep -qi "; ${attribute}" <<< "${COOKIE_LINE};" || fail "il cookie della sessione non ha ${attribute}: ${COOKIE_LINE}"
done
SESSION="$(sed -E 's/^[Ss]et-[Cc]ookie: (pannello_sessione=[^;]*).*/\1/' <<< "${COOKIE_LINE}")"
echo "✓ Entra apre la sessione in un cookie HttpOnly, Secure, con la sua scadenza"

PAGE="$(curl -fsS --max-time 10 "${REMOTE[@]}" -H "cookie: ${SESSION}" "${URL}")" || fail "con la sessione la pagina non risponde"
grep -q 'Che cosa vuoi aggiornare?' <<< "${PAGE}" || fail "con la sessione la pagina non mostra l'ingresso"
grep -q '_action=panel.signOut' <<< "${PAGE}" || fail "con la sessione la pagina non ha Esci"
echo "✓ con la sessione la pagina mostra l'ingresso, anche da fuori"

for action in preview signUpload; do
  STATUS="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -b "${COOKIES}" "${REMOTE[@]}" -H 'accept: application/json' \
    "http://localhost:${PORT}/_actions/panel.${action}" --form-string x=1)"
  [ "${STATUS}" = 200 ] || fail "da fuori, con la sessione, /_actions/panel.${action} risponde ${STATUS}"
done
echo "✓ la sessione arriva alle Action che il browser chiama su /_actions/"

BEFORE="$(cat src/content/homepage/hero.yml)"
curl -sS --max-time 10 -o /dev/null "${REMOTE[@]}" "${URL}?_action=panel.save" \
  --form-string page=homepage --form-string section=hero --form-string lang=it \
  --form-string "sha=$(git hash-object src/content/homepage/hero.yml)" \
  --form-string content.section=hero --form-string 'content.title=Intruder'
[ "$(cat src/content/homepage/hero.yml)" = "${BEFORE}" ] || fail "da fuori, senza sessione, Salva ha scritto il file"
echo "✓ da fuori, senza sessione, Salva non scrive"

OUT="$(curl -sS --max-time 10 -o /dev/null -D - "${REMOTE[@]}" -H "cookie: ${SESSION}" "${URL}?_action=panel.signOut" --form-string x=1)"
grep -qi '^location: /pannello/accesso?outcome=signed-out' <<< "${OUT}" || { echo "${OUT}"; fail "Esci non rimanda all'accesso"; }
grep -qi '^set-cookie: pannello_sessione=deleted' <<< "${OUT}" || { echo "${OUT}"; fail "Esci non cancella il cookie"; }
echo "✓ Esci cancella il cookie e rimanda all'accesso"
