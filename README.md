# pannello

Il pannello dei contenuti dei siti nati dal template `vetrina`, in un pacchetto solo: `@elia97/pannello`. Chi scrive modifica testi, immagini e liste in moduli generati dagli schemi Zod delle sezioni, salva su un ramo `content/` con la GitHub App del sito e pubblica con una PR che si unisce da sola a CI verde.

Il pannello è nato dalla sonda di `vetrina` (Elia97/vetrina#289); le voci ancora da fare stanno in `docs/ROADMAP.md`.

## Uso in un sito

```sh
pnpm add @elia97/pannello
```

L'integrazione inietta la pagina `/pannello`, resa a richiesta, e legge le sezioni da un modulo del sito:

```js
// astro.config.mjs
import panel from '@elia97/pannello'

export default defineConfig({
  integrations: [panel({ sections: './src/lib/panel/sections.ts' })],
})
```

```ts
// src/lib/panel/sections.ts
import { definePanelSections } from '@elia97/pannello'

export const sections = definePanelSections({
  hero: { title: 'Homepage · Hero', file: 'src/content/homepage/hero.yml', schema: heroSchema },
})
```

Le Action si registrano con la chiave `panel`, che la pagina chiama per nome:

```ts
// src/actions/index.ts
import { panelActions } from '@elia97/pannello/actions'

export const server = { contact, panel: panelActions }
```

Il modulo nasce dallo schema: testo, area di testo (`widget: 'textarea'`), scelta da un `z.enum`, immagine (`widget: 'image'`), gruppi e liste, con le etichette da `.meta({ label, hint })`. L'Action valida con lo stesso schema, e un valore che lo schema rifiuta torna con il suo messaggio.

`defineFormAction(scope, handler)` è il confine degli errori di un'Action che riceve un `FormData`: un `ActionError` passa com'è, un `PanelError` diventa un `ActionError` con il suo codice, ogni altro errore si registra con lo scope e al browser arriva solo un messaggio generico.

## Dove scrive

- **Con la GitHub App** configurata, ovunque: legge e scrive sul ramo dei contenuti, che crea dal principale al primo salvataggio, e Pubblica apre la PR con l'unione automatica in squash. Una versione superata torna 409 da GitHub e il pannello chiede di ricaricare. L'unione automatica si fida solo delle regole del ramo: senza il controllo `ci` obbligatorio su `main` la PR si unisce subito.
- **Senza App**, solo con `astro dev` e da loopback: scrive sui file del sito. Un host esterno o un `X-Forwarded-For`, come quello di un tunnel, hanno 403.
- Altrimenti la pagina risponde 403 e le Action `FORBIDDEN`.

| Variabile | |
|---|---|
| `PANEL_GITHUB_APP_ID` | l'ID della GitHub App del sito |
| `PANEL_GITHUB_INSTALLATION_ID` | l'installazione dell'App sulla repo del sito |
| `PANEL_GITHUB_PRIVATE_KEY` | la chiave privata dell'App, con gli a capo scritti `\n`; in alternativa `PANEL_GITHUB_PRIVATE_KEY_PATH`, il percorso del file `.pem` |
| `PANEL_GITHUB_REPO` | `owner/repo` del sito |
| `PANEL_BASE_BRANCH` | il ramo principale, `main` se manca |
| `PANEL_CONTENT_BRANCH` | il ramo dei contenuti, `content/pannello` se manca |

L'App vuole sulla repo del sito i permessi *Contents* e *Pull requests* in scrittura.

**Il YAML resta com'è.** Un file salvato senza modifiche resta identico byte per byte. Un valore cambiato si sostituisce nel testo originale, con commenti e virgolette; una lista che cambia riscrive soltanto la sua chiave, e il resto del file non si tocca.

## Sviluppo

```sh
pnpm install
pnpm run ci         # Biome, tipi, codice morto, lingua, commenti, test con copertura, complessità
pnpm run build      # dist/: il JavaScript, le dichiarazioni e i componenti .astro
pnpm run test:pack  # il tarball installato in test/fixture-site, costruito e provato con astro dev
```

## Pubblicare

Una release quando una modifica è pronta: i siti la ricevono da Dependabot.

```sh
git switch -c chore/release-X.Y.Z
npm pkg set version=X.Y.Z
git diff                                  # una riga sola: "version" in package.json
git commit -am "chore(release): X.Y.Z"
git push -u origin chore/release-X.Y.Z
gh pr create --title "chore(release): X.Y.Z" --body ""
gh pr checks --watch                      # la CI verde, che il ruleset di main chiede
gh pr merge --squash --delete-branch && git switch main && git pull
git tag -a vX.Y.Z -m "vX.Y.Z"             # sul commit unito, non su quello del branch
git push origin vX.Y.Z
```

Il tag va creato **annotato** e sul commit che lo squash ha scritto su `main`. Il resto lo fa `.github/workflows/release.yml`, sul push di un tag `v*`: controlla che il tag corrisponda a `version`, rilancia il gate, la build e il test del tarball, pubblica su npm con trusted publishing (OIDC) e provenance, e crea la release su GitHub con le note generate. Niente `pnpm publish` dal terminale.

Il rilascio è fatto quando lo confermano tre cose: `git ls-remote --tags origin` mostra `vX.Y.Z^{}`; il workflow «Rilascio» sul tag è verde; `curl -fsS https://registry.npmjs.org/@elia97%2Fpannello/X.Y.Z` risponde con il manifesto della versione.

Su GitHub ci sono un ruleset sui tag `v*`, che ne vieta modifica e cancellazione, e un ruleset `main`, senza eccezioni, che vieta il push forzato e la cancellazione e chiede una PR, unita solo con lo squash, e il controllo «Gate, build e pacchetto impacchettato» verde. Il ruleset lo chiede con il `name:` del job in `ci.yml`: rinominare il job ferma ogni PR finché il ruleset non lo segue.

**La prima pubblicazione.** npm configura il trusted publisher solo su un pacchetto che esiste già, e una configurazione nuova scade se non pubblica entro due giorni. Per questo la `0.0.0` è un segnaposto vuoto, pubblicato a mano una volta sola: poi su npmjs.com il trusted publisher per `Elia97/pannello` e `release.yml`, e la `0.1.0` esce dal tag come tutte le altre.
