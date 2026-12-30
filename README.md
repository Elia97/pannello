# pannello

Il pannello dei contenuti dei siti nati dal template `vetrina`, in un pacchetto solo: `@elia97/pannello`. Chi scrive modifica testi, immagini e liste in moduli generati dagli schemi Zod delle sezioni, salva su un ramo `content/` con la GitHub App del sito e pubblica con una PR che si unisce da sola a CI verde.

Il pannello è nato dalla sonda di `vetrina` (Elia97/vetrina#289); le voci ancora da fare stanno in `docs/ROADMAP.md`.

## Uso in un sito

```sh
pnpm add @elia97/pannello
```

Serve `astro` dalla 7.3.7. L'integrazione inietta la pagina `/pannello` e quella d'accesso `/pannello/accesso`, rese a richiesta, con le rotte del connettore (§ Claude nel pannello), e legge il registro delle pagine da un modulo del sito:

```js
// astro.config.mjs
import panel from '@elia97/pannello'

export default defineConfig({
  integrations: [panel({ pages: './src/lib/panel/pages.ts' })],
})
```

```ts
// src/lib/panel/pages.ts
import { definePanelPages } from '@elia97/pannello'

export const pages = definePanelPages({
  homepage: {
    title: 'Homepage',
    sections: {
      hero: { title: 'Hero', file: 'src/content/homepage/hero.yml', schema: heroSectionSchema() },
    },
  },
})
```

Ogni sezione è un singleton, raggruppato nel menu sotto la sua pagina. Il registro è la forma che i generatori di officina scrivono: `gen:collection` apre la pagina, `gen:section` aggiunge la sezione nel suo `sections`.

Le lingue non si elencano: il pannello le prende da `i18n` di `astro.config` (per una voce `{ path, codes }`, la cartella è `path`), e dove ce n'è più di una chi scrive la sceglie sopra il modulo. Il `file` del registro è quello della lingua di default; quello di un'altra lingua sta nella cartella della lingua accanto, `src/content/homepage/en/hero.yml`, come nel template.

**Un file solo per tutte le lingue.** Dove il sito tiene le traduzioni nello stesso campo, `title: { it: …, en: … }`, una sezione o una collection lo dice con `singleFile: true`:

```ts
const translated = z.strictObject({ it: z.string().min(1), en: z.string().min(1) })

hero: {
  title: 'Hero',
  file: 'src/content/homepage/hero.yml',
  singleFile: true,
  schema: z.strictObject({ title: translated.meta({ label: 'Titolo' }), photo: imageSchema() }),
},
```

Il pannello legge e scrive soltanto quel file, senza la cartella `en/`, e sopra il modulo non fa scegliere la lingua; l'opzione serve anche a un contenuto che ha una lingua sola, come le impostazioni. Accanto possono stare sezioni e collection con un file per lingua. Un oggetto che ha per chiavi solo lingue del sito, fra cui quella di default, e per valori solo testi è un testo tradotto, con o senza l'opzione: i suoi campi stanno affiancati dove c'è spazio, e senza un'etichetta loro si chiamano «Italiano» e «Inglese».

Le Action si registrano con la chiave `panel`, che la pagina chiama per nome:

```ts
// src/actions/index.ts
import { panelActions } from '@elia97/pannello/actions'

export const server = { contact, panel: panelActions }
```

Il modulo nasce dallo schema: testo, area di testo (`widget: 'textarea'`), indirizzo web, email e telefono dai formati di Zod 4 (`z.url()`, `z.email()`, `z.e164()`, gli altri formati come testo), numero da `z.number()` con i limiti e il passo dello schema, scelta da un `z.enum`, scelta multipla da `z.array(z.enum(…))`, data da `z.coerce.date()` o `z.iso.date()`, sì/no da `z.boolean()`, immagine (§ Le immagini), PDF (§ I PDF), video (§ I video), un testo o una lista di testi da `z.union([z.string(), z.array(z.string())])`, riferimenti alle voci di una collection da `reference('…')` (§ Le collection), gruppi, liste e sequenze fisse da `z.tuple([…])`, contenuti di un tipo fra più ed elenchi di blocchi da `z.discriminatedUnion(…)` (qui sotto, «I blocchi»), con le etichette e gli aiuti da `.meta({ label, hint })`. Un elemento di una lista si apre e si chiude, e in testa porta il suo numero con il campo `title` o `name` o, se è vuoto, con il primo testo scritto: prima fra i suoi campi, poi dentro i gruppi e i campi a più tipi, non dentro le liste; di un testo tradotto, quello nella lingua di default. Una sequenza fissa ha un campo per posizione, senza aggiungere, togliere o spostare: l'etichetta è quella dell'elemento, altrimenti il suo numero. Un elemento facoltativo o con un default, e una coda aperta (`z.tuple([…], z.string())`), non si rendono. Un testo o una lista di testi è un'area sola, una riga per voce: una riga si salva come testo, più righe come lista, le righe vuote non contano, e senza modifiche resta la forma che c'era nel file. Ogni altra unione non si rende. Un tipo che il pannello non sa rendere ferma il registro quando si carica, con il percorso del campo (`works.order`): `definePanelPages` e `definePanelCollections` descrivono ogni schema, e il test dei registri del sito lo trova prima del deploy. L'Action valida con lo stesso schema. Un valore che lo schema rifiuta torna con il messaggio in italiano sul campo che lo ha, il focus sul primo campo da correggere e il modulo con quanto scritto; un messaggio scritto nello schema vince su quello del pannello, e arriva così a chi scrive.

**I nomi delle opzioni.** Una scelta mostra i valori dello schema, come stanno nel file. Con `options` in `.meta()` un'opzione prende un nome per chi scrive:

```ts
day: z.enum(['Monday', 'Tuesday']).meta({ label: 'Giorno', options: { Monday: 'Lunedì', Tuesday: 'Martedì' } }),
tags: z.array(z.enum(['news', 'guide'])).meta({ label: 'Argomenti', options: { guide: 'Guida' } }),
```

Nel file si salva sempre il valore, mai il nome. Un'opzione senza nome mostra il valore. In una lista i nomi possono stare anche sull'enum; se ci sono tutti e due, valgono solo quelli del campo. Un nome per un'opzione che lo schema non ha ferma il registro quando si carica (`unknown option "monday" named at "events.day"`).

**I blocchi.** Una `z.discriminatedUnion` di oggetti è un contenuto di un tipo fra più, ciascuno con i suoi campi. In una lista fa un elenco di blocchi; da sola, un campo che è una cosa o l'altra:

```ts
const media = z.discriminatedUnion('kind', [
  imageSchema().extend({ kind: z.literal('photo') }).meta({ label: 'Foto' }),
  z.strictObject({ kind: z.literal('video'), src: videoSchema(), title: z.string().min(1) }).meta({ label: 'Video' }),
])

const opening = z.strictObject({ type: z.literal('opening'), title: z.string().min(1) }).meta({ label: 'Apertura' })
const gallery = z
  .strictObject({ type: z.literal('gallery'), items: z.array(media).min(1) })
  .meta({ label: 'Galleria', hint: 'Esce a tutta larghezza.' })

cover: media.meta({ label: 'Copertina' }).optional(),
blocks: z
  .array(z.discriminatedUnion('type', [opening, gallery]))
  .refine((blocks) => blocks.filter(({ type }) => type === 'opening').length === 1, 'Serve un’apertura, una sola.')
  .meta({ label: 'Blocchi' }),
```

- **In una lista** un menu accanto ad «Aggiungi» sceglie il tipo, e l'elemento nasce con i campi e i default di quel tipo. In testa porta numero, tipo e testo, come «1 · Apertura · Benvenuti»; un blocco con la sola foto porta il suo testo alternativo. Il tipo di un elemento che c'è già non cambia: si toglie, e se ne aggiunge un altro.
- **Un campo solo** ha in cima il menu «Tipo», con «Nessuno» dove è facoltativo. Cambiare tipo mostra gli altri campi, e nel file restano soltanto quelli del tipo scelto.
- Il nome e l'aiuto di un tipo stanno nel `.meta()` della sua opzione; senza `label` si vede il valore, `gallery`. Ogni opzione è un oggetto, e il campo che la distingue è uno `z.literal` con un testo solo: un'altra forma ferma il registro quando si carica (`option 2 at "works.blocks" is not an object with one text as "type"`).
- L'errore di un `.refine()` si legge dove sta nello schema: sulla lista, su un blocco intero, o sul campo che nomina in `path`.
- Un contenuto di un tipo che lo schema non ha più, o rimasto senza il campo che lo distingue, resta nel modulo, e Salva si ferma finché non lo si toglie o sostituisce.

**Il `ClientRouter`.** Il sito lo può usare: i moduli del pannello portano `data-astro-reload`, e il router li lascia al browser anche quando la build lo carica nelle pagine del pannello. Senza, partirebbero in GET.

`defineFormAction(scope, handler)` è il confine degli errori di un'Action che riceve un `FormData`: un `ActionError` passa com'è, un `PanelError` diventa un `ActionError` con il suo codice, ogni altro errore si registra con lo scope e al browser arriva solo un messaggio generico.

## L'aspetto

Il pannello ha un aspetto suo, neutro e uguale per ogni sito, separato dal CSS del sito: il disegno sta in `docs/UX.md`. Del sito entrano tre opzioni dell'integrazione, tutte facoltative:

```js
panel({ pages: './src/lib/panel/pages.ts', accent: '#9a3412', logo: '/favicon.svg', name: 'Studio Rossi' })
```

- `accent`, un colore esadecimale (`#9a3412` o `#93c`): il segno del sito in cima al menu, i pulsanti principali, il contorno del focus, il campo segnato nel canvas e il pulsante della mail d'accesso. Il testo sull'accento è bianco o nero, quello con il contrasto maggiore; il focus lo usa solo se si vede sul fondo dei campi (3:1), altrimenti è nero; un valore che non è esadecimale ferma la configurazione. Senza, l'accento è l'inchiostro della pagina. Il pannello segue il tema chiaro o scuro del sistema, e nello scuro l'accento si schiarisce tenendo la sua tinta.
- `logo`, l'indirizzo di un'immagine del sito, in un quadrato da 32 px in cima al menu. Senza, il quadrato porta le iniziali del nome sull'accento.
- `name`, il nome del sito in cima al menu. Senza, l'host di `site` di `astro.config`, se c'è.

Dopo «Entra» si arriva all'ingresso, `/pannello` senza parametri: le pagine con le loro sezioni e le raccolte con il numero delle voci. «Inizio», in cima al menu, ci riporta. Su schermo largo il menu sta a sinistra, sempre aperto; sotto i 768 px si apre dal pulsante in alto e si chiude con ✕, con Esc o scegliendo una voce, anche senza JavaScript.

## L'anteprima mentre si scrive

Accanto al modulo di una sezione o di una voce c'è il canvas: la sezione com'è sul sito, che si aggiorna mentre si scrive. Un clic su un suo testo apre il campo nel modulo, e il campo a fuoco si vede segnato nel canvas. Su schermo largo sta a destra del modulo, con le larghezze Computer, Tablet e Telefono; sotto i 1152 px modulo e anteprima sono due schede. Senza JavaScript non c'è. Il sito intero lo mostra l'anteprima di Vercel, dopo Salva (§ Dove scrive).

Il sito dà all'integrazione il suo layout, e al registro il componente di ogni sezione:

```js
// astro.config.mjs
panel({ pages: './src/lib/panel/pages.ts', layout: './src/layouts/document.astro' })
```

```ts
// src/lib/panel/pages.ts
import Hero from '@/components/homepage/hero.astro'

hero: { title: 'Hero', file: 'src/content/homepage/hero.yml', schema: heroSectionSchema(), component: Hero },
```

- `layout` è un componente che rende il documento, con il CSS e i font del sito, e mette la sezione nel suo `<slot />`: riceve soltanto `title`. Meglio quello senza testata e piè di pagina. Senza `layout`, o per una sezione senza `component`, il pannello resta come senza canvas.
- `component` di una sezione riceve come props i valori dello schema, come `<Hero {...data} />`. Quello di una collection, facoltativo anche lui, riceve `entry` con `id`, `collection` e `data`, e il corpo di un documento Markdown nel suo `<slot />`.
- Con `singleFile` il componente riceve i valori con tutte le lingue, `title: { it: …, en: … }`, e sceglie con `Astro.currentLocale`: nella barra del canvas chi scrive passa da una lingua all'altra. Se i componenti del sito vogliono i testi già in una lingua, al registro si dà un componente che la sceglie e li chiama.

I componenti li importa soltanto la route del canvas, `/pannello/anteprima`: il pannello e le Action leggono il registro senza, e il CSS del sito non arriva nel pannello. La route risponde a chi può salvare, riceve i valori del modulo, li valida con lo schema e non scrive niente. Il Markdown lo trasforma [marked](https://marked.js.org), che può scostarsi dal sito nelle virgolette tipografiche e nei colori del codice.

Per riconoscere i testi, nel solo canvas ogni valore di testo porta in coda il nome del suo campo in caratteri invisibili, che il pannello legge e toglie. Un componente che confronta un testo con un valore fisso (`kind === 'Ecommerce'`) lì non lo trova: per quello lo schema ha `z.enum`, che non si marca, come non si marcano indirizzi e immagini. Quando compaiono elementi nuovi il pannello lancia `astro:page-load` nella pagina del canvas, l'evento di `<ClientRouter />`, così gli script del sito si legano a quelli. Sono nuovi quelli aggiunti e quelli che il pannello rifà interi invece di ritoccarli: un elemento che ne sostituisce uno con altri attributi o senza una classe in comune, un video con un altro indirizzo, uno che uno script aveva avvolto in un altro, come fa il pin di GSAP. A ogni evento lo script disfa ciò che aveva legato prima e ricomincia.

Il canvas è un iframe della stessa origine, che il sito deve ammettere. Nella CSP della pagina del pannello serve `frame-src 'self'`; se `vercel.json` vieta gli iframe a tutto il sito, un'eccezione per la sola route del canvas, dopo la regola generale:

```json
{
  "source": "/pannello/anteprima/:path*",
  "headers": [
    { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
    { "key": "Content-Security-Policy", "value": "frame-ancestors 'self'" }
  ]
}
```

Se il browser lo vieta, o un componente si rompe, il canvas dice che non si carica e il modulo continua a salvare.

## Le collection

Le voci di una collection — i servizi, gli articoli — si elencano, si aggiungono, si modificano e si tolgono. Il registro sta in un secondo modulo del sito, che `gen:collection` di officina scrive con una chiave per collection:

```js
// astro.config.mjs
panel({ pages: './src/lib/panel/pages.ts', collections: './src/lib/panel/collections.ts' })
```

```ts
// src/lib/panel/collections.ts
import { definePanelCollections } from '@elia97/pannello'

export const collections = definePanelCollections({
  services: { title: 'Servizi', folder: 'src/content/services', format: 'yaml', schema: servicesSchema },
  blog: { title: 'Articoli', folder: 'src/content/blog', format: 'markdown', schema: blogSchema },
})
```

Nel menu le collection stanno sotto «Raccolte». Una voce è un file della cartella: `<indirizzo>.yml` per i dati, `<indirizzo>.md` per i documenti, dove i campi vengono dal frontmatter e il corpo si scrive in un'area di testo, con «Inserisci una foto» per le foto fra i paragrafi (§ Le immagini). Nell'elenco, in ordine di indirizzo, una voce si mostra con il suo `title`, nella lingua di default se è un testo tradotto, o con l'indirizzo se non lo ha; un altro campo si dice con `titleField` (qui sotto); se lo schema ha il campo `draft` e la voce lo ha vero, accanto c'è «Bozza».

L'indirizzo lo sceglie chi crea la voce, con lettere minuscole, cifre e trattini, e poi non cambia: diventa il nome del file e, nel sito, quello della pagina. Il pannello rifiuta un indirizzo già usato e il nome di una lingua del sito. In un sito con più lingue la voce della lingua di default sta nella cartella, quelle delle altre in `<lingua>/` accanto, come nel template: creare scrive la voce in tutte le lingue con lo stesso contenuto, da tradurre poi, e togliere la toglie da tutte, in un commit solo. Togliere chiede conferma, e su una voce cambiata da quando la si è aperta non toglie niente. Con `singleFile: true` (§ Uso in un sito) una voce è un file solo, che si crea e si toglie da solo; il corpo di un documento Markdown ha allora una lingua sola.

**Il campo che fa da titolo.** Una collection senza `title` dice con `titleField` quale campo la nomina, nell'elenco, nei riferimenti e in testa alla voce:

```ts
partners: { title: 'Partner', folder: 'src/content/partners', format: 'yaml', schema: partnersSchema, titleField: 'name' },
```

Il campo è un testo, anche tradotto (`{ it: …, en: … }`, nella lingua di default). Dove è vuoto valgono il `title` e poi l'indirizzo, come senza l'opzione. Un nome che lo schema non ha, o un campo che non è un testo, ferma `definePanelCollections` (`titleField "nome" is not a text field of "partners"`).

**I riferimenti.** Un campo `reference('categories')` di `astro:content` è un menu a scelta fra le voci di quella collection, con il loro titolo, e dove è facoltativo ha anche «Nessuna»; `z.array(reference('accessories'))` è un gruppo di caselle, con il massimo e il minimo dello schema, che tiene l'ordine del file e mette in coda le voci aggiunte.

```ts
category: reference('categories').meta({ label: 'Categoria' }),
accessories: z.array(reference('accessories')).max(4).meta({ label: 'Accessori' }).default([]),
```

- La collection citata deve stare nel registro del pannello. Se manca, `definePanelCollections` si ferma con il percorso del campo e il suo nome (`unknown collection "categories" at "products.category"`); per una sezione, che sta in un altro registro, l'errore arriva quando la si apre.
- Nel file si scrive l'id della voce: `fucili` nella lingua di default, `en/fucili` nelle altre, come gli id che dà il loader `glob` con le voci in `<lingua>/`. Una collection con `singleFile` si cita sempre senza la lingua, `fucili`, e una voce con un file solo cita quelle della lingua di default. Il modulo propone le voci della lingua aperta, e una voce nuova cita in ogni lingua quelle della sua: se la voce scelta manca in una lingua, il pannello non crea niente e lo dice sul campo.
- `reference()` accetta qualunque testo, e che la voce esista lo controlla il pannello quando si salva. Un riferimento che nel file c'era già, a una voce tolta, si vede con «(non c'è più)» e resta finché non lo si cambia. Togliere una voce non avvisa se altre la citano.

## Le immagini

Il pacchetto esporta lo schema dell'immagine, da usare al posto di `image()` di Astro, che accetta solo file locali:

```ts
import { backgroundSchema, imageSchema } from '@elia97/pannello'

z.strictObject({
  photo: imageSchema().meta({ label: 'Foto' }),           // { src, alt }: il testo alternativo è obbligatorio
  background: backgroundSchema().optional(),              // { src }: uno sfondo non ne ha
})
```

`src` è un indirizzo di Cloudinary, `https://res.cloudinary.com/…`, o un percorso del sito che comincia con `/`, come i segnaposto in `public/`. Nel modulo il campo mostra l'anteprima e «Carica una foto»: il browser chiede la firma all'Action `panel.signUpload`, che risponde solo a chi può salvare, manda la foto direttamente a Cloudinary e tiene l'indirizzo che Cloudinary restituisce in un campo nascosto; la foto resta nel contenuto quando si salva. Dove l'immagine è facoltativa, «Togli la foto» svuota anche il testo alternativo. La firma vale un'ora e ammette solo jpg, png, webp, avif e gif.

| Variabile | |
|---|---|
| `CLOUDINARY_URL` | `cloudinary://<api_key>:<api_secret>@<cloud_name>`, come la dà la console di Cloudinary del committente |

Senza la variabile «Carica una foto» risponde che il caricamento non è configurato, e l'immagine si cambia soltanto nel file. La CSP del sito deve ammettere `https://res.cloudinary.com` fra le immagini e `https://api.cloudinary.com` fra le connessioni della pagina del pannello.

**Una foto nel corpo.** Sopra il corpo di un documento Markdown «Inserisci una foto» apre una finestra con lo stesso caricamento e il testo alternativo, obbligatorio come in `imageSchema()`. «Inserisci nel testo» scrive `![testo alternativo](https://res.cloudinary.com/…)` nel punto del cursore, dopo il testo selezionato se ce n'è, e Ctrl+Z la annulla. I caratteri che in Markdown hanno un senso, come `[` e `*`, nel testo alternativo si scrivono con `\` davanti. Le dimensioni della foto non si scrivono: nel sito le decide chi rende il Markdown.

## I PDF

`pdfSchema()` è il campo di un PDF, come un menù o un listino:

```ts
import { pdfSchema } from '@elia97/pannello'

menu: pdfSchema().meta({ label: 'Menù' }).optional(),
```

Il valore è l'indirizzo del file, un testo: di Cloudinary o un percorso del sito che comincia con `/`, e finisce in `.pdf`. Nel sito si usa come `href` di un link. Nel modulo ci sono «Carica un PDF», il nome del file con il link per aprirlo e, dove è facoltativo, «Togli il PDF». Il caricamento è quello delle foto, con la stessa `CLOUDINARY_URL` e la stessa CSP: il file va su Cloudinary, mai nel repository, e l'indirizzo porta il nome del file con un suffisso che lo rende unico. Un file che non è un PDF, o che supera i 10 MB, il massimo del piano gratuito di Cloudinary, si rifiuta prima di mandarlo. Un PDF protetto da password Cloudinary non lo accetta. Togliere o sostituire un PDF non lo cancella da Cloudinary.

**La consegna dei PDF va accesa.** Sul piano gratuito Cloudinary accetta un PDF ma non lo consegna: il link risponde 401 finché nella console, in Settings → Security, non si accende «Allow delivery of PDF and ZIP files» ([i PDF su Cloudinary](https://cloudinary.com/documentation/ts_how_to_upload_manage_and_deliver_pdf_files)). Si fa una volta per account, prima di dare il pannello a chi scrive: il pannello non se ne accorge.

## I video

`videoSchema()` è il campo di un video:

```ts
import { videoSchema } from '@elia97/pannello'

reel: videoSchema().meta({ label: 'Video' }).optional(),
```

Il valore è l'indirizzo del video su Cloudinary, un testo che comincia con `https://res.cloudinary.com/<cloud_name>/video/upload/`: un percorso del sito qui non vale. Titolo, descrizione, data e poster, dove servono, sono altri campi del sito. Nel modulo ci sono «Carica un video», l'anteprima da riprodurre e, dove è facoltativo, «Togli il video». Il caricamento è quello delle foto, con la stessa `CLOUDINARY_URL`, e una barra dice a che punto è; Salva aspetta che finisca. Si caricano MP4, MOV e WebM fino a 100 MB, il massimo di un video sul piano gratuito di Cloudinary ([i piani](https://cloudinary.com/pricing/compare-plans)): un altro file, o uno più grande, si rifiuta prima di mandarlo. Togliere o sostituire un video non lo cancella da Cloudinary.

**La CSP.** Oltre a ciò che serve alle foto (§ Le immagini), la pagina del pannello chiede `https://res.cloudinary.com` in `media-src`: senza, il video si carica ma l'anteprima resta vuota.

**Nel sito** l'indirizzo è quello del file originale, con la versione e l'estensione di chi lo ha caricato. Un MOV di un telefono non si vede in tutti i browser: il sito lo chiede a Cloudinary convertito, con una trasformazione come `f_auto,q_auto` dopo `/video/upload/` ([la consegna dei video](https://cloudinary.com/documentation/video_manipulation_and_delivery)). L'anteprima del pannello mostra l'originale.

## Chi entra

Pagina e Action del pannello rispondono a una sessione valida, e in sviluppo anche a una richiesta da loopback: lo decide l'indirizzo del client, quindi con `astro dev --host` chi arriva dalla rete locale passa dall'accesso, anche se manda `Host: localhost`.

Chi scrive mette la sua email in `/pannello/accesso` e riceve da Brevo un link valido 15 minuti. Il link non è a uso singolo, perché il pannello non ha un archivio dove segnarlo: si può riaprire finché non scade. Apre una pagina con il pulsante «Entra», che fa l'accesso con un POST, così un filtro della posta che apre i link da solo non entra al posto di chi scrive. Un indirizzo scritto male torna subito con l'errore sul campo; per tutti gli altri la risposta alla richiesta è la stessa, e non arriva prima di 2 secondi, così il tempo dell'invio a Brevo non si distingue; un errore di Brevo finisce solo nel log del server. La pagina non dice chi può entrare.

**Il limite alle richieste.** Ogni link è una mail, e consuma la quota di Brevo che il sito usa anche per il form di contatto. A un indirizzo ammesso il pannello ne manda al massimo 5 in 15 minuti; oltre, la risposta resta la stessa, la mail non parte e il log del server lo dice. Chi scrive entra comunque, perché i link già ricevuti valgono altrettanto. Il conto sta nella memoria della funzione: si azzera con un avvio a freddo, e ogni istanza ha il suo.

Contro chi insiste da uno stesso IP serve una regola nel Vercel Firewall, da creare a mano nel progetto del sito, perché `vercel.json` non ammette i limiti di frequenza:

- condizioni, in alternativa: la query `_action` è uguale a `panel.requestLink`; il percorso comincia con `/_actions/panel.requestLink`;
- azione: Rate Limit con finestra fissa di 10 minuti, 10 richieste, chiave IP, risposta 429.

Vercel conta per regione, e sul piano Hobby ammette una sola regola di questo tipo per progetto ([Rate Limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)).

La sessione sta in un cookie firmato, `HttpOnly`, `Secure` e `SameSite=Lax`, che vale 8 ore; «Esci» lo cancella. Il cookie ha path `/`, perché lo ricevano anche le Action che il browser chiama su `/_actions/`, come l'anteprima e il caricamento di foto, PDF e video. A ogni richiesta l'indirizzo della sessione si ricontrolla fra gli ammessi: togliere un indirizzo dalla variabile chiude anche la sua sessione, e cambiare il segreto le chiude tutte.

Il link punta al `site` di `astro.config`, o, se manca, all'origine della richiesta; con `astro dev` sempre all'origine della richiesta. In una preview il link porta quindi al `site`, cioè in produzione. Con l'adapter Node e senza `site`, l'origine è giusta solo se il dominio sta in `security.allowedDomains`. Senza `BREVO_API_KEY`, in sviluppo il link si legge nel log di `astro dev`; in produzione il log registra l'errore e la mail non parte.

| Variabile | |
|---|---|
| `PANEL_SESSION_SECRET` | il segreto che firma link e sessione, di almeno 32 caratteri: `openssl rand -base64 32` |
| `PANEL_ALLOWED_EMAILS` | gli indirizzi che possono entrare, separati da virgola |
| `PANEL_EMAIL_FROM` | il mittente della mail, verificato in Brevo |
| `BREVO_API_KEY` | la chiave di Brevo, la stessa del form di contatto del sito |

Senza le prime tre l'accesso non è attivo: da fuori la pagina risponde 403 e le Action `FORBIDDEN`.

## Claude nel pannello

Il sito può avere un connettore per Claude, un server [MCP](https://modelcontextprotocol.io) remoto accanto al pannello: chi lo aggiunge chiede a Claude di leggere e aggiornare i contenuti. Claude ha quattro strumenti, e solo `save_content` scrive:

- `list_content`: le pagine con le loro sezioni, le raccolte con le voci e le bozze, e le lingue;
- `read_content`: fino a 20 sezioni o voci per volta, in una lingua. Di ciascuna dà i valori come sono nel file, il testo in Markdown e lo `sha` della versione letta, con la descrizione dei campi che il modulo ha: etichette, aiuti, limiti, scelte, default e le voci che un riferimento può indicare. Come il pannello, legge dal ramo dei contenuti quando ha modifiche non pubblicate, e la risposta lo dice. Di una raccolta senza una voce dà soltanto i campi, per scriverne una nuova;
- `save_content`: fino a 20 contenuti per volta, modifiche e voci nuove insieme, in un commit solo. Passa dagli stessi controlli di Salva, e se un contenuto ha un errore non salva niente e dice a Claude ogni campo da correggere. Se una versione è cambiata dopo la lettura, gli dice di rileggere;
- `preview_status`: l'anteprima di Vercel delle modifiche salvate è pronta, con il suo indirizzo, in costruzione o fallita.

**Che cosa Claude può fare.** Leggere, modificare sezioni e voci, creare una voce. Manda soltanto i campi che cambiano: gli altri restano come sono, un elenco si sostituisce intero, e un campo facoltativo si può togliere. Una voce nuova nasce in tutte le lingue del sito con gli stessi valori, come dal pannello, e le traduzioni si salvano dopo. I commit si riconoscono dal titolo, `fix(content): … salvato da Claude`, con l'elenco dei file quando sono più d'uno.

**Che cosa non può fare.** Pubblicare e togliere una voce restano a una persona, nel pannello: ciò che Claude salva va sul ramo dei contenuti, come con Salva, e sul sito pubblico arriva con Pubblica. Non carica foto, PDF o video: riusa quelli che sono già nei contenuti.

Un `hint` dello schema, quindi, non aiuta soltanto chi scrive nel modulo: lo legge anche Claude.

**Un file che non si legge.** Se lo YAML di un contenuto non è valido, `read_content` e `save_content` dicono a Claude quale file è: lo corregge una persona, nel repository.

**Come si accende.** Con l'accesso del pannello già attivo (§ Chi entra), servono due cose:

- `site` in `astro.config`: gli indirizzi del connettore vengono da lì, quindi il connettore è quello del sito in produzione, non delle preview;
- `PANEL_CONNECTOR_SECRET`, un segreto suo, di almeno 32 caratteri: `openssl rand -base64 32`. Su Vercel va soltanto nell'ambiente Production, e diverso da `PANEL_SESSION_SECRET`.

Senza, le rotte del connettore rispondono 404 e il pannello resta com'è.

**Come si aggiunge in Claude.** Fra i connettori di Claude, uno personalizzato con l'indirizzo `https://<sito>/pannello/mcp`, scritto senza barra in fondo; in Claude Code, `claude mcp add --transport http <nome> https://<sito>/pannello/mcp`. Claude apre la pagina di autorizzazione del sito: chi non è già entrato nel pannello passa dal link via email, da aprire nello stesso browser, e torna lì. La pagina dice con quale indirizzo si entra, chi chiede, dove torna e che cosa Claude potrà fare.

**Come si scollega.** Un collegamento scade da solo 90 giorni dopo l'autorizzazione, e poi si rifà. Prima di allora, dove si cambia una variabile serve un deploy nuovo di produzione, perché Vercel la dà solo ai deploy successivi; quelli vecchi tengono i valori di prima, e se il loro indirizzo è pubblico vanno protetti o cancellati:

- togliere il connettore in Claude ferma quel Claude;
- togliere un indirizzo da `PANEL_ALLOWED_EMAILS` scollega ogni Claude entrato con quell'indirizzo;
- cambiare `PANEL_CONNECTOR_SECRET` li scollega tutti, senza chiudere il pannello: chi resta si ricollega.

**Che cosa non si può revocare da solo.** Il pannello non ha un archivio dei collegamenti, e i token sono firmati, non segnati: con un indirizzo comune a più persone non si scollega una persona sola, e non c'è un elenco di chi è collegato. Per la stessa ragione un token di rinnovo già sostituito resta valido fino alla fine dei 90 giorni, e un codice di autorizzazione per il minuto in cui vale, ma soltanto per chi ha la sua chiave PKCE. Il rimedio è lo stesso: cambiare il segreto.

**Chi si può collegare.** Soltanto Claude: il pannello riconosce i client dal loro documento sotto `https://claude.ai/oauth/`, e torna solo agli indirizzi che il documento elenca. Per Claude Code il ritorno è su `localhost`, con una porta che cambia a ogni collegamento. In sviluppo, con il segreto impostato, una richiesta da loopback non ha bisogno del token, come per il pannello.

**Nel sito** non c'è altro da aggiungere, nemmeno nella CSP. Il connettore non si collega dove `astro.config` ha `trailingSlash: 'always'`, e la build lo dice; con un `base` diverso da `/` non è provato. Un firewall o un middleware che ferma le richieste senza browser deve lasciar passare `/pannello/mcp`, `/pannello/token`, `/.well-known/oauth-protected-resource` e `/.well-known/oauth-authorization-server`, con ciò che segue.

## Dove scrive

- **Con la GitHub App** configurata, ovunque: legge e scrive sul ramo dei contenuti, che crea dal principale al primo salvataggio, e Pubblica apre la PR con l'unione automatica in squash. L'unione automatica si fida solo delle regole del ramo, e senza il controllo `ci` obbligatorio la PR si unirebbe subito: per questo Pubblica legge prima le regole del ramo principale e, se il ruleset non chiede `ci`, rifiuta senza aprire la PR. Con la regola stretta dei siti nati da vetrina, che unisce una PR solo con il ramo aggiornato, Pubblica unisce prima il principale nel ramo dei contenuti; se i due hanno cambiato le stesse righe lo dice e non apre la PR, e il conflitto lo risolve chi segue il sito. Unita la PR, il primo salvataggio riporta il ramo sul principale, anche dove la repo non cancella da sola i rami uniti; fino ad allora il pannello legge dal principale e non mostra anteprime.
- **Senza App**, solo con `astro dev`: scrive sui file del sito, da loopback o con una sessione. Un client della rete, un host esterno o un `X-Forwarded-For`, come quello di un tunnel, senza sessione vanno all'accesso.
- Altrimenti la pagina risponde 403 e le Action `FORBIDDEN`.

| Variabile della App | |
|---|---|
| `PANEL_GITHUB_APP_ID` | l'ID della GitHub App del sito |
| `PANEL_GITHUB_INSTALLATION_ID` | l'installazione dell'App sulla repo del sito |
| `PANEL_GITHUB_PRIVATE_KEY` | la chiave privata dell'App, con gli a capo scritti `\n`; in alternativa `PANEL_GITHUB_PRIVATE_KEY_PATH`, il percorso del file `.pem` |
| `PANEL_GITHUB_REPO` | `owner/repo` del sito |
| `PANEL_BASE_BRANCH` | il ramo principale, `main` se manca |
| `PANEL_CONTENT_BRANCH` | il ramo dei contenuti, `content/pannello` se manca |

L'App vuole sulla repo del sito i permessi *Contents* e *Pull requests* in scrittura, e *Deployments* in lettura per l'anteprima.

**Salva e Pubblica.** Salva sta in una barra ferma in fondo allo schermo mentre il modulo scorre. L'esito compare in un riquadro sotto il titolo della pagina. Salva e Pubblica durano qualche secondo: il pulsante dice che cosa sta facendo, e fino alla risposta non si salva né si pubblica una seconda volta; Salva aspetta anche una foto, un PDF o un video che si sta caricando. Se nel frattempo qualcuno ha salvato la stessa sezione, da un'altra scheda o da un altro dispositivo, il pannello lo dice e il modulo tiene quanto scritto: salvarlo di nuovo sostituisce la versione attuale, «Ricarica la versione attuale» la mostra e scarta le modifiche.

**Un file che non si apre.** Se lo YAML di un contenuto non è valido, la sua pagina si apre senza modulo e dice quale file è. Se si rompe mentre qualcuno lo modifica lo dice Salva, che non scrive niente, e il modulo tiene quanto scritto. Va corretto nel repository; una voce si può anche togliere, dal pannello.

**L'anteprima.** Con la GitHub App, sotto l'esito c'è il link all'anteprima di Vercel dell'ultimo salvataggio. Il pannello la legge dallo stato del deploy che Vercel scrive su GitHub per il commit di testa del ramo dei contenuti, senza un token di Vercel. Finché il deploy si costruisce, la pagina lo dice e ricontrolla ogni 5 secondi, per 5 minuti al massimo. Se le preview del progetto Vercel sono protette, chi scrive deve poterle aprire: un account del team, o la protezione tolta sulle preview.

**Il YAML resta com'è.** Un file salvato senza modifiche resta identico byte per byte, anche il frontmatter di un documento. Un valore cambiato si sostituisce nel testo originale, con commenti e virgolette; una lista che cambia riscrive soltanto la sua chiave; una chiave nuova si aggiunge in fondo, e una tolta esce con le sue righe. In una chiave riscritta i testi lunghi, piegati (`>-`) o su una riga sola, vanno a capo a 80 colonne: in un file scritto da un altro strumento il primo salvataggio sposta gli a capo di tutta la chiave, quelli dopo no. Un campo facoltativo che nel file c'è ma è vuoto, come `eyebrow: ''`, resta com'era se lo schema lo accetta; uno che aveva un contenuto, svuotato, esce. Il resto del file non si tocca, nemmeno un commento scritto sopra la chiave tolta. Un valore uguale al default dello schema, che nel file manca, non si scrive: salvare una voce senza `draft` non aggiunge `draft: false`. Lo stesso vale per un sì/no facoltativo lasciato spento e per una lista facoltativa vuota. Gli a capo di un testo, che il browser manda come `\r\n`, si scrivono `\n`. Il modulo lo mostra però già scritto, come fa il sito, anche in una voce nuova e in un elemento aggiunto a una lista; un gruppo facoltativo che nel file manca resta vuoto, perché il sito lì non mostra niente.

## Sviluppo

```sh
pnpm install
pnpm run ci         # Biome, tipi, codice morto, lingua, commenti, test con copertura, complessità
pnpm run build      # dist/: il JavaScript, le dichiarazioni e i componenti .astro
pnpm run test:pack  # il tarball installato in test/fixture-site, costruito, con i moduli e il connettore provati sulla build, e provato con astro dev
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
