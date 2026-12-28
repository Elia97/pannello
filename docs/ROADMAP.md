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
| 2 | L'interfaccia del pannello | 3 | 🟢 done |
| 3 | Il connettore per Claude | — | 🟡 seeded |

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
- [x] I token neutri del disegno — colori, testo, spazi, raggi, ombre — come variabili CSS del pannello
- [x] L'accento e il logo nelle opzioni dell'integrazione, facoltativi, con il testo sull'accento che sceglie il colore per il contrasto
- [x] Il menu laterale su schermo largo, e sul telefono un menu che si apre e si chiude

### 2.2 feat(panel): i campi del modulo

dipende da: 2.1

Checklist:
- [x] Testo, area di testo, numero, data, scelta e sì/no come nel disegno, con aiuto, facoltativo ed errore
- [x] Gruppi e liste, con aggiungi, sposta e togli
- [x] L'immagine con l'anteprima, il caricamento in corso e il testo alternativo

### 2.3 feat(panel): l'accesso, l'ingresso, gli stati e le pagine delle raccolte

dipende da: 2.1

Checklist:
- [x] La pagina d'accesso, il link inviato e «Entra»
- [x] La pagina d'ingresso dopo «Entra», con le pagine, le loro sezioni e le raccolte, e «Inizio» in cima al menu
- [x] L'attesa, gli esiti, l'anteprima e il conflitto di Salva e Pubblica, con i testi nuovi di `docs/UX.md`
- [x] L'elenco delle voci, con «Bozza» accanto alle voci in bozza, la voce nuova e la conferma di rimozione
- [x] Il contrasto e il focus visibile su ogni schermata, con l'accento più chiaro e più scuro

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
- [x] Il componente di ogni sezione in `definePanelPages`, e quello della voce in `definePanelCollections`, facoltativo: senza, il canvas non c'è e P1 e P3 restano come sono
- [x] La route del canvas, solo con una sessione valida, che valida i valori con lo schema e rende il componente con il CSS del sito; il Markdown di una voce si trasforma al momento
- [x] I campi di testo marcati nella sola anteprima, e il canvas che li riconosce: il contorno con il nome del campo, il clic che apre l'elemento e mette a fuoco il campo, il campo a fuoco segnato nel canvas
- [x] L'aggiornamento 300 ms dopo l'ultimo tasto senza ricaricare l'iframe, con «Aggiornata», «Si aggiorna…», «Aspetta i campi segnati» (CL-AN1) e il canvas che non si carica (CL-AN2)
- [x] Le larghezze Computer, Tablet e Telefono, e sul telefono le schede Modulo e Anteprima
- [x] Nel README che cosa aggiunge il sito, come per Cloudinary: `frame-src 'self'` nella CSP della pagina del pannello e l'eccezione di `vercel.json` per la route del canvas

Sovrapposizioni: la 2.1 scrive i token e il layout che la 2.2, la 2.3 e la 2.4 usano; la 2.2 e la
2.3 toccano lo stesso stato di errore sul campo, che sta nella 2.2; la 2.2 e la 2.4 lo stesso
elemento di lista che si apre e mette a fuoco un campo; la 2.1 e la 2.4 la colonna del modulo, che
il canvas stringe a 448 px.

## Milestone 3 — Il connettore per Claude

**Fonte:** Elia, 27/12/2026: chi aggiorna i siti chiede a Claude di leggere e cambiare i contenuti, attraverso il pannello
**GitHub Milestone:** #3 (https://github.com/Elia97/pannello/milestone/3)

Claude si collega a un server MCP remoto. Il pacchetto lo aggiunge al sito come fa con le sue pagine,
e chi lo usa scrive in Claude l'indirizzo `https://<sito>/pannello/mcp`. Claude legge, modifica e
crea; pubblicare e togliere una voce restano a una persona, nel pannello. È un lavoro interno, senza
giornate da dire.

Le scelte del 27/12:

- **Un connettore per sito, nel pacchetto.** Un connettore unico si può aggiungere dopo, come
  servizio leggero davanti a quelli dei siti.
- **L'accesso è OAuth con token firmati, senza un archivio.** Si entra con gli indirizzi del
  pannello. I token hanno un segreto loro, `PANEL_CONNECTOR_SECRET`: cambiarlo scollega ogni Claude
  senza chiudere il pannello. Un collegamento scade comunque dopo 90 giorni.
- **Più modifiche, un commit solo**, segnato come di Claude, perché ogni commit costruisce
  un'anteprima di Vercel. Se una non passa la validazione non si salva niente.
- **Nessuna foto da caricare**: Claude riusa quelle già nei contenuti.
- **Il consenso** (28/12): uno strumento che dà a Claude un potere nuovo chiede di autorizzare di
  nuovo i collegamenti che ci sono già. Il codice si scrive con il primo strumento che ne ha bisogno
  dopo la 0.13.0: il connettore esce per la prima volta con tutti e quattro gli strumenti, quindi
  nessun collegamento è più vecchio di loro. Non serve cambiare `PANEL_CONNECTOR_SECRET`.

Che cosa chiede Claude, letto nella sua documentazione il 27/12/2026
([connettori](https://claude.com/docs/connectors/building),
[accesso](https://claude.com/docs/connectors/building/authentication),
[diagnosi](https://claude.com/docs/connectors/building/troubleshooting)):

- **Il trasporto** è Streamable HTTP, sulla porta 443 e senza redirect verso un altro host: nel
  redirect Claude perde il token. Una chiamata dura al massimo 240 secondi e un risultato circa
  150.000 caratteri; prima, però, vale il `maxDuration` del sito, 20 secondi nel portfolio.
- **Il protocollo** è la revisione 2026-07-28, ma alcuni collegamenti usano ancora `initialize`: lo
  stesso indirizzo risponde a tutti e due. Lo fa `createMcpHandler` di `@modelcontextprotocol/server`
  2.x, senza sessioni e con `Request` e `Response` standard; la 1.x di `@modelcontextprotocol/sdk` si
  ferma al 2025-11-25.
- **La scoperta** parte da un 401 con `WWW-Authenticate: Bearer resource_metadata="…"`, poi dai
  documenti sotto `/.well-known/`. Il campo `resource` è identico all'indirizzo scritto in Claude.
- **Il client** non si registra: Claude manda come `client_id` l'indirizzo di un documento suo
  (Client ID Metadata Document), se i metadati dichiarano `client_id_metadata_document_supported: true`
  e `none` fra i metodi di `/token`. Così non serve un archivio dei client.
- **Il codice** usa PKCE con S256; il ritorno è `https://claude.ai/api/mcp/auth_callback`, e per
  Claude Code un indirizzo di loopback su una porta qualsiasi.
- **I token** si chiedono con un POST `application/x-www-form-urlencoded`, con risposta entro 10
  secondi. Claude li rinnova da solo; un rinnovo rifiutato risponde `invalid_grant`.

**Che cosa costa non avere un archivio.** Il codice e il token di rinnovo non si possono segnare come
usati: il codice vale un minuto ed è legato a PKCE, e un token di rinnovo già sostituito resta valido
fino alla fine dei 90 giorni del collegamento. La documentazione di Claude chiede di sostituirli a
ogni rinnovo, e la specifica di invalidare quello vecchio: la prima cosa si fa, la seconda no. Il
rimedio è il segreto del connettore, che li chiude tutti.

**Le prove vere**, sul portfolio in produzione, con l'account di Elia:

1. dopo la 3.1 e la sua release: Claude si collega e dice che cosa c'è nel sito;
2. dopo la 3.4 e la sua release: Claude legge e salva una modifica, dà l'anteprima, e una persona la
   pubblica dal pannello.

Il portfolio dichiara il pannello `^0.4.2`: il passaggio alla versione nuova e il segreto su Vercel
sono lavoro del suo repository. Il passaggio alla 0.12.1 non aspetta questa milestone.

| Sotto-task | Issue |
|---|---|
| 3.1 Claude si collega e vede che cosa c'è nel sito | #101 |
| 3.2 Claude legge i contenuti | #102 |
| 3.3 più contenuti, da valori, in un commit solo | #103 |
| 3.4 Claude salva le modifiche e crea le voci | #104 |

### 3.1 feat(connector): Claude si collega e vede che cosa c'è nel sito

È la voce che mette alla prova il piano: l'accesso senza un archivio, con il client vero di Claude.
Per questo porta insieme l'accesso, l'indirizzo MCP e un solo strumento, quanto basta per la prima
prova in produzione.

Le rotte nuove stanno accanto a quelle del pannello, iniettate da `src/integration.ts`: `mcp`,
`autorizza` e `token` sotto la rotta del pannello, e i due documenti sotto `/.well-known/`. La firma
dei token è quella di `src/access.ts`, con uno scopo diverso per ciascuno, e a ogni richiesta
l'indirizzo si ricontrolla fra gli ammessi, come nella sessione.

Due ostacoli già visti nel codice:

- il controllo dell'origine di Astro rifiutava con 403 un POST di modulo senza `Origin`, come quello
  di Claude a `/token`: nella 7.0.0 succede, nella 7.3.7 e nelle successive no. Il pacchetto ammette
  da `astro` 7.0.0;
- la CSP dei siti ha `form-action 'self'`, e un browser può applicarla anche al redirect che segue
  l'invio: dopo «Autorizza» la pagina torna a Claude con una navigazione sua, non con un redirect
  del POST, e il sito non deve aggiungere niente.

Checklist:
- [ ] `PANEL_CONNECTOR_SECRET`, di almeno 32 caratteri: senza, o senza l'accesso del pannello, le rotte del connettore rispondono 404 e il pannello resta com'è
- [ ] I metadati della risorsa e del server di autorizzazione sotto `/.well-known/`, anche con il percorso di `/pannello/mcp` in coda, e il 401 che li indica; l'indirizzo viene dal `site` di `astro.config`
- [ ] La pagina di autorizzazione: chi non ha una sessione passa dal link via email e torna lì; mostra l'indirizzo con cui si entra, l'host di chi chiede e quello del ritorno, e che cosa Claude potrà fare
- [ ] Il documento del client letto soltanto da `https://claude.ai/oauth/`, senza seguire redirect, con un limite di tempo e di dimensione; il ritorno confrontato con quelli del documento, e il loopback senza guardare la porta
- [ ] `/token` con il codice e con il rinnovo: PKCE S256, `client_id`, ritorno e `resource` ricontrollati; il codice vale un minuto, il token d'accesso un'ora, e il rinnovo non sposta mai la fine dei 90 giorni; gli errori sono quelli di OAuth, `invalid_grant` compreso
- [ ] `/pannello/mcp` con `@modelcontextprotocol/server`, dipendenza nuova del pacchetto, nelle due generazioni del protocollo: un token valido, o in sviluppo una richiesta da loopback come per il pannello; 403 a un `Origin` che non è del sito né di Claude
- [ ] Lo strumento `list_content`, di sola lettura: le pagine con le sezioni, le raccolte con le voci e le bozze, e le lingue
- [ ] `test:pack` fa il giro intero sulla build — 401, metadati, autorizzazione, token, rinnovo, chiamata — con un client finto
- [ ] La versione minima di `astro` alzata a una che lascia passare il POST di Claude
- [ ] Nel README come si accende, come si aggiunge in Claude, come si scollega e che cosa non si può revocare da solo

### 3.2 feat(connector): Claude legge i contenuti

dipende da: 3.1

Per cambiare un contenuto Claude deve vederlo com'è e sapere che cosa ogni campo accetta. La
descrizione dei campi esiste già: è quella di `describeObject`, da cui nasce il modulo, con etichette,
aiuti, limiti e scelte, e `fillReferences` ci mette le voci che un riferimento può indicare.

Checklist:
- [ ] Lo strumento `read_content`, di sola lettura: una o più sezioni o voci, nella lingua chiesta, con i valori del file, il testo del Markdown e lo `sha` della versione letta
- [ ] Con ogni contenuto la descrizione dei suoi campi, compresi i tipi di un blocco, i default e le voci dei riferimenti, senza ripeterla per contenuti con lo stesso schema
- [ ] Un indirizzo che non c'è, una lingua sbagliata o un risultato oltre il limite di Claude tornano come errore dello strumento, con che cosa chiedere al suo posto
- [ ] I contenuti si leggono dal ramo dei contenuti quando ha modifiche non pubblicate, come nel pannello, e la risposta lo dice

### 3.3 feat(save): più contenuti, da valori, in un commit solo

Oggi il salvataggio parte dal modulo del browser: `validContent` di `src/save.ts` legge un
`FormData`, e `saveFile` scrive un file per volta. L'archivio GitHub sa già scrivere più file in un
commit, con `commitTree` di `src/github-entries.ts`, ma soltanto per creare e togliere. Il pannello
continua a salvare come prima, dalla stessa strada.

I valori che non vengono dal modulo portano un caso nuovo: una chiave che lo schema non conosce.
`z.object` la ignora nella validazione, e finirebbe scritta nel file.

Checklist:
- [ ] La validazione e la riscrittura separate dalla lettura del `FormData`: il modulo e i valori arrivano allo stesso punto, con i default omessi e il YAML che resta com'è
- [ ] Una chiave sconosciuta, a qualunque profondità, è un errore sul suo campo, `__proto__` compreso
- [ ] L'archivio, locale e GitHub, scrive in un commit solo file cambiati e file nuovi: controlla lo `sha` di ciascuno, e se uno è superato non scrive niente
- [ ] Gli errori di tutti i contenuti insieme, ciascuno con il suo campo, e niente di scritto se ce n'è uno
- [ ] Il messaggio del commit lo decide chi chiama

### 3.4 feat(connector): Claude salva le modifiche e crea le voci

dipende da: 3.2, 3.3

Claude manda soltanto le chiavi che cambiano, non il contenuto intero: un campo facoltativo
dimenticato non si perde. Pubblicare e togliere una voce non sono fra gli strumenti: Claude dà
l'indirizzo del pannello, dove il pulsante Pubblica c'è in ogni pagina.

Checklist:
- [ ] Lo strumento `save_content`: modifiche a sezioni e voci, con lo `sha` letto, e voci nuove, fino a 20 contenuti per volta in un commit solo; una chiave assente resta com'è, `null` toglie un campo facoltativo
- [ ] Una voce nuova nasce in tutte le lingue del sito, come dal pannello, e con le stesse regole per l'indirizzo
- [ ] Il commit segnato come di Claude, con l'elenco dei file quando sono più d'uno, nella forma Conventional dei siti
- [ ] Un errore di validazione dice a Claude ogni campo da correggere; una versione superata gli dice di rileggere
- [ ] Lo strumento `preview_status`, di sola lettura: l'anteprima di Vercel pronta con il suo indirizzo, in costruzione o fallita; `save_content` risponde subito, senza aspettarla
- [ ] Le annotazioni dei quattro strumenti, `readOnlyHint` e `destructiveHint`, e nelle descrizioni che le foto si riusano da quelle già nei contenuti e che pubblica una persona
- [ ] Nel README che cosa Claude può e non può fare

Sovrapposizioni: la 3.1, la 3.2 e la 3.4 toccano lo stesso elenco di strumenti e la stessa sezione
del README; la 3.3 e la 3.4 lo stesso salvataggio. La 3.3 non dipende dalla 3.1 e può andare
in parallelo.
