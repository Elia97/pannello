Il pacchetto `@elia97/pannello`: il pannello dei contenuti dei siti nati dal template `vetrina`. Il metodo di lavoro — commenti, commit e PR, lingua, pianificazione — sta nel plugin `metodo` e in `metodo.md` del repository `Elia97/metodo`: le sue regole `[HARD]` valgono anche qui. Questo file porta solo lo stack e le convenzioni del codice.

## Stack e convenzioni

- **Gestore di pacchetti**: solo pnpm via corepack, con la versione fissata in `packageManager`. Niente npm o yarn.
- **Node**: la versione di `.nvmrc`.
- **Formatter e linter**: Biome, dal preset di officina (`@elia97/officina/biome`).
- **TypeScript**: `tsc` compila `src/` in `dist/` con le dichiarazioni; i sorgenti si importano fra loro con l'estensione `.ts`, che la build riscrive in `.js`. I componenti `.astro` si copiano in `dist/` così come sono, e per questo importano i moduli con `.js`: funzionano solo dal pacchetto costruito, e li prova `pnpm run test:pack`.
- **Zod** viene da `astro/zod`, quello del sito: il generatore dei campi riconosce i tipi dello schema con `instanceof`.
- **I testi dell'interfaccia** stanno in `src/messages.ts`, in italiano: il pannello parla con chi scrive i contenuti.
- **Test**: Vitest, con `astro:actions` e il modulo virtuale delle sezioni sostituiti da `test/stubs/` e `test/fixtures/`; i dati di prova sono in inglese. La copertura ha le sue soglie in `vitest.config.ts`.

## Il gate

`pnpm run ci`, poi `pnpm run build` e `pnpm run test:pack`. Il rilascio esce da un tag: README § Pubblicare.
