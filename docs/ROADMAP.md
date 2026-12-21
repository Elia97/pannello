# Roadmap

> Elenco del codice da scrivere. Modello: **una milestone = una GitHub Milestone = N issue = N PR**
> (una issue = una PR = un commit squash). Le issue si implementano con `/metodo:pr <issue-number>`,
> mai inline da questo file; una milestone si semina con `/metodo:milestone <N>`.
>
> Il pacchetto non ha un committente suo: le giornate stanno nella milestone del template da cui il
> lavoro nasce, e lì si contano.

## Status

| # | Milestone | gg | Status |
|---|---|---|---|
| 1 | Il pannello per i siti | nelle 8 della Milestone 1 di `vetrina` | 🟢 done |
| 2 | L'interfaccia del pannello | 3 | 🟡 seeded |

## Milestone 1 — Il pannello per i siti

**Fonte:** la Milestone 1 di `vetrina`, «Il pannello dei contenuti» (Elia97/vetrina#291)
**GitHub Milestone:** #1 (https://github.com/Elia97/pannello/milestone/1)

Il pacchetto, nato dal codice della sonda, ha il modulo dallo schema, la riscrittura del YAML, gli
archivi locale e GitHub, la pagina e le Action. Queste voci lo portano a ciò che il template aspetta
per la sua 1.6 (Elia97/vetrina#292), che dipende dalla 1.3, dalla 1.4, dalla 1.5 e dalla 1.7. I
numeri sono quelli della roadmap di `vetrina`, perché le dipendenze della 1.6 li nominano così; la
1.7 è nata qui, dalla 1.3 divisa in due.

| Sotto-task | Issue |
|---|---|
| 1.2 l'accesso con il link via email | #5 |
| 1.3 i moduli di tutte le sezioni | #6 |
| 1.4 le immagini su Cloudinary con l'upload firmato | #7 |
| 1.5 l'anteprima e le salvaguardie di Salva e Pubblica | #8 |
| 1.7 le voci delle collection | #9 |

### 1.2 feat(panel): l'accesso con il link via email

dipende da: 1.1

Chi scrive mette la sua email e riceve da Brevo un link valido pochi minuti; gli indirizzi ammessi
stanno in una variabile d'ambiente del sito, senza database né password. Oggi, con la GitHub App
configurata, pagina e Action rispondono a chiunque: questa voce viene prima di ogni sito che la
configura.

Il link non è a uso singolo, perché senza un archivio non si può segnare come usato: vale una
quindicina di minuti e si può riaprire finché non scade. Apre una pagina con il pulsante «Entra»,
che fa l'accesso con un POST, così un filtro della posta che apre i link da solo non entra al
posto di chi scrive.

Checklist:
- [x] Il link firmato, a scadenza breve, e la pagina con «Entra» che lo scambia con la sessione
- [x] La sessione in un cookie firmato, `HttpOnly` e `Secure`, con la sua scadenza e l'uscita
- [x] Pagina e Action del pannello rispondono solo a una sessione valida, in locale anche da loopback
- [x] La stessa risposta per un indirizzo ammesso e per uno che non lo è, perché la pagina non dica chi può entrare

### 1.3 feat(panel): i moduli di tutte le sezioni

dipende da: 1.1

Ogni sezione è un singleton raggruppato per pagina, e in un sito con più lingue uno per sezione e per
lingua. Oggi il registro è un elenco piatto di sezioni e il menu le mostra in fila; un errore dello
schema torna come un messaggio solo in cima, e la pagina si ricarica dall'archivio perdendo quanto
scritto.

Checklist:
- [x] Il registro con la pagina e la lingua di ogni sezione, nella forma che `gen:section` di officina scrive, senza elenchi tenuti a mano
- [x] Il menu raggruppato per pagina, e la lingua da scegliere dove ce n'è più di una
- [x] Gli errori dello schema in italiano, sul campo che li ha, e il modulo che tiene quanto scritto

### 1.4 feat(panel): le immagini su Cloudinary con l'upload firmato

dipende da: 1.1, 1.2, 1.3

Un campo immagine carica la foto sull'account Cloudinary del committente, con la firma da una rotta
del sito per chi ha fatto l'accesso; il sito le serve da Cloudinary.

Il pacchetto esporta lo schema dell'immagine — l'indirizzo Cloudinary, e il testo alternativo dove
lo schema lo prevede: un'immagine sì, uno sfondo no —, e il template lo usa al posto di `image()`
di Astro, che accetta solo file locali e che il generatore dei campi non riconosce. Oggi il campo
immagine è un testo con il percorso.

Checklist:
- [x] Lo schema dell'immagine esportato dal pacchetto, con e senza testo alternativo
- [x] La rotta che firma l'upload, solo con una sessione valida
- [x] Il campo con il caricamento, l'anteprima e il testo alternativo obbligatorio dove lo schema lo ha

### 1.5 feat(panel): l'anteprima e le salvaguardie di Salva e Pubblica

dipende da: 1.1, 1.2, 1.3

Salva scrive già sul ramo `content/` e Pubblica apre già la PR con l'unione automatica; una
versione superata torna già come conflitto, ma chiede di rifare la modifica. Questa voce aggiunge
ciò che manca perché chi scrive veda e non perda niente. L'anteprima si legge dallo stato del
deploy che Vercel scrive su GitHub per il commit, con la GitHub App del sito e senza un token di
Vercel: il permesso in lettura che serve all'App va nel README.

Checklist:
- [x] L'anteprima di Vercel del ramo dopo il salvataggio
- [x] Lo stato di attesa su Salva e Pubblica, che durano secondi
- [x] Pubblica rifiuta se il ramo principale non ha il controllo `ci` obbligatorio, perché senza regole l'unione automatica unisce subito
- [x] Un salvataggio su una versione superata chiede di ricaricare, con il modulo della 1.3 che tiene quanto scritto

### 1.7 feat(panel): le voci delle collection

dipende da: 1.1, 1.2, 1.3

Le voci delle collection si aggiungono, si modificano e si tolgono, con l'indirizzo fissato alla
creazione. Oggi l'archivio sa soltanto leggere e riscrivere un file che esiste: creare e togliere
sono nuovi, in locale e con GitHub.

Checklist:
- [x] Il registro delle collection, nella forma che `gen:collection` di officina scrive
- [x] L'elenco delle voci di una collection, e la voce nuova con l'indirizzo che non cambia dopo
- [x] Creare e togliere un file nell'archivio locale e in quello GitHub, con la stessa protezione dalle versioni superate
- [x] Togliere una voce chiede conferma

Sovrapposizioni: la 1.3 e la 1.4 toccano lo stesso generatore dei campi, che la 1.4 estende con il
campo immagine; la 1.3 e la 1.5 lo stesso ritorno del modulo dopo un errore; la 1.3 e la 1.7 il
registro e il menu; la 1.2, la 1.4, la 1.5 e la 1.7 lo stesso controllo della sessione sulle Action.

## Milestone 2 — L'interfaccia del pannello

**Fonte:** Elia, 21/12/2026: il pacchetto ha soltanto lo stile minimo di `src/panel-layout.astro`
**GitHub Milestone:** #2 (https://github.com/Elia97/pannello/milestone/2)
**Disegno:** `docs/UX.md` e il file Figma «Pannello · Wireframe» (https://www.figma.com/design/1A0BjkKOmIBpPrp1xZjmNf)

La Milestone 1 ha portato il pannello che funziona; l'aspetto è rimasto quello della sonda, circa
190 righe di CSS globale in `src/panel-layout.astro`: una colonna da 42rem, `system-ui`, grigi e
nero, il menu come una fila di link. Il pannello prende il posto di Keystatic nei siti nuovi ed è
ciò che il cliente vede quando aggiorna da solo testi e immagini: l'interfaccia è parte del
prodotto. Questa milestone non nasce da una milestone di un template, e le sue 3 giornate si
contano qui.

Le scelte del 21/12:

- **Prima il disegno, in Figma, con il metodo UI/UX**: i flussi di chi aggiorna il sito, i
  wireframe con gli stati e i casi limite, poi la grafica sui componenti del kit shadcn/ui. Il
  codice parte dalle schermate approvate da Elia, e le voci qui sotto si seminano dopo
  l'approvazione, perché i loro dettagli vengono dal disegno.
- **Il disegno è approvato** da Elia il 21/12: le schermate, gli stati e le scelte stanno in
  `docs/UX.md` e nel file Figma; il font resta `system-ui`.
- **Il canvas di anteprima**, approvato da Elia la sera del 21/12 dopo una prova su una copia del
  portfolio: la sezione com'è sul sito accanto al modulo, aggiornata mentre si scrive, e il clic su
  un testo che porta al suo campo (`docs/UX.md` § Il canvas di anteprima). È la voce 2.4, e porta
  la milestone da 2 a 3 giornate. Mostra la sola sezione, e così resta: il sito intero lo mostra
  l'anteprima di Vercel dopo Salva. Ciò che chiede ai siti fuori dal pacchetto — `gen:section` di
  officina che scrive il componente, l'eccezione in `vercel.json` del template `vetrina` — sta
  nelle loro repo.
- **La pagina d'ingresso**, P6, approvata da Elia la sera del 21/12: dopo «Entra» le pagine del
  sito con le loro sezioni e le raccolte, e «Inizio» in cima al menu (`docs/UX.md` § Le scelte del
  disegno); entra nella 2.3.
- **Un aspetto neutro, uguale per ogni sito, con l'accento del sito**: il sito passa
  all'integrazione un colore d'accento e il logo, e chi scrive riconosce il suo sito; il pannello
  non legge i token del template, e la sua pagina resta separata dal CSS del sito.

Le schermate da disegnare: l'accesso — l'email, il link inviato, «Entra» —; la pagina d'ingresso; il menu con le pagine,
le sezioni, le raccolte e la lingua; il modulo di una sezione; l'elenco delle voci, la voce e la
voce nuova; la conferma di rimozione; Salva e Pubblica con l'attesa, l'esito, l'anteprima e il
conflitto; gli errori sul campo. Ciascuna su schermo largo e sul telefono.

| Sotto-task | Issue |
|---|---|
| 2.1 i token, l'accento del sito e l'impaginazione | #32 |
| 2.2 i campi del modulo | #33 |
| 2.3 l'accesso, l'ingresso, gli stati e le pagine delle raccolte | #34 |
| 2.4 il canvas di anteprima | #35 |

### 2.1 feat(panel): i token, l'accento del sito e l'impaginazione

dipende da: il disegno approvato

Le variabili CSS del pannello prendono il posto dei colori scritti nelle regole, e il layout quello
della colonna singola.

Checklist:
- [ ] I token neutri del disegno — colori, testo, spazi, raggi, ombre — come variabili CSS del pannello
- [ ] L'accento e il logo nelle opzioni dell'integrazione, facoltativi, con il testo sull'accento che sceglie il colore per il contrasto
- [ ] Il menu laterale su schermo largo, e sul telefono un menu che si apre e si chiude

### 2.2 feat(panel): i campi del modulo

dipende da: 2.1

Checklist:
- [ ] Testo, area di testo, numero, data, scelta e sì/no come nel disegno, con aiuto, facoltativo ed errore
- [ ] Gruppi e liste, con aggiungi, sposta e togli
- [ ] L'immagine con l'anteprima, il caricamento in corso e il testo alternativo

### 2.3 feat(panel): l'accesso, l'ingresso, gli stati e le pagine delle raccolte

dipende da: 2.1

Checklist:
- [ ] La pagina d'accesso, il link inviato e «Entra»
- [ ] La pagina d'ingresso dopo «Entra», con le pagine, le loro sezioni e le raccolte, e «Inizio» in cima al menu
- [ ] L'attesa, gli esiti, l'anteprima e il conflitto di Salva e Pubblica, con i testi nuovi di `docs/UX.md`
- [ ] L'elenco delle voci, con «Bozza» accanto alle voci in bozza, la voce nuova e la conferma di rimozione
- [ ] Il contrasto e il focus visibile su ogni schermata, con l'accento più chiaro e più scuro

### 2.4 feat(panel): il canvas di anteprima

dipende da: 2.1, 2.2

Accanto al modulo di una sezione o di una voce, la sezione com'è sul sito, aggiornata mentre si
scrive, e il clic su un testo che porta al suo campo (`docs/UX.md` § Il canvas di anteprima). La
prova del 21/12 su una copia del portfolio ha retto: la route rende la sezione in circa 6 ms, e il
canvas si aggiorna circa 160 ms dopo la fine della scrittura.

Fuori da questa voce, dopo il suo rilascio: `gen:section` e `gen:collection` di officina scrivono
il componente nel registro, e il template `vetrina` ammette l'iframe: `frame-src 'self'` nella
CSP della pagina del pannello, che il sito scrive in `src/lib/csp/directives.ts`, e in `vercel.json`
un'eccezione per la sola route del canvas, con `SAMEORIGIN` e `'self'`.

Checklist:
- [ ] Il componente di ogni sezione in `definePanelPages`, e quello della voce in `definePanelCollections`, facoltativo: senza, il canvas non c'è e P1 e P3 restano come sono
- [ ] La route del canvas, solo con una sessione valida, che valida i valori con lo schema e rende il componente con il CSS del sito; il Markdown di una voce si trasforma al momento
- [ ] I campi di testo marcati nella sola anteprima, e il canvas che li riconosce: il contorno con il nome del campo, il clic che apre l'elemento e mette a fuoco il campo, il campo a fuoco segnato nel canvas
- [ ] L'aggiornamento 300 ms dopo l'ultimo tasto senza ricaricare l'iframe, con «Aggiornata», «Si aggiorna…», «Aspetta i campi segnati» (CL-AN1) e il canvas che non si carica (CL-AN2)
- [ ] Le larghezze Computer, Tablet e Telefono, e sul telefono le schede Modulo e Anteprima
- [ ] Nel README che cosa aggiunge il sito, come per Cloudinary: `frame-src 'self'` nella CSP della pagina del pannello e l'eccezione di `vercel.json` per la route del canvas

Sovrapposizioni: la 2.1 scrive i token e il layout che la 2.2, la 2.3 e la 2.4 usano; la 2.2 e la
2.3 toccano lo stesso stato di errore sul campo, che sta nella 2.2; la 2.2 e la 2.4 lo stesso
elemento di lista che si apre e mette a fuoco un campo; la 2.1 e la 2.4 la colonna del modulo, che
il canvas stringe a 448 px.
