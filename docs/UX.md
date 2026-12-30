# L'interfaccia del pannello — analisi, casi limite e flussi

21/12/2026. Il disegno della Milestone 2 della roadmap, prima delle schermate: chi usa il pannello,
che cosa gli può andare storto, i percorsi che deve fare. Le schermate stanno nel file Figma
«Pannello · Wireframe» (https://www.figma.com/design/1A0BjkKOmIBpPrp1xZjmNf), nelle pagine Flussi
e Wireframe; il testo che fa fede è questo, e il file lo ripete.

I codici passano da qui alle schermate: P per le pagine, CL per i casi limite, FL per i flussi. I
testi delle schermate sono quelli di `src/messages.ts`, e l'esempio fisso è il portfolio: la pagina
Homepage, la sezione «Che cosa faccio», la raccolta Lavori.

## Chi usa il pannello

| Chi | Che cosa vuole | Come lo misura |
|---|---|---|
| **Chi scrive**: il cliente, o chi per lui aggiorna il sito | Cambiare un testo o una foto e vederla online senza chiamare nessuno | Una modifica, dall'email del link alla pubblicazione, in meno di cinque minuti e senza aiuto |
| **Chi segue il sito**: lo sviluppatore | Che chi scrive non rompa il sito, e che i casi che non sa risolvere arrivino a lui | Nessuna pubblicazione che rompe la build; i conflitti arrivano con un messaggio che li nomina |

Chi scrive non sa che cosa sono un ramo, una PR o un file YAML, apre il pannello poche volte al
mese, spesso dal telefono, e ha paura di rompere qualcosa. Le parole dell'interfaccia sono le sue:
pagine, sezioni, raccolte, voci, Salva, Pubblica.

Regole che il disegno non cambia:

- **Salva e Pubblica sono due passi**: Salva mette le modifiche da parte e ne costruisce
  l'anteprima; Pubblica le porta sul sito, tutte insieme, dopo la verifica.
- **Una sezione è un modulo**: i campi vengono dallo schema del sito, in quell'ordine, con
  etichetta, aiuto e limiti dello schema.
- **Niente JavaScript obbligatorio**: ogni azione è un modulo che funziona anche senza script; lo
  script aggiunge l'attesa, le liste, l'anteprima, il caricamento delle foto e il canvas.
- **L'aspetto è neutro e uguale per ogni sito**; del sito entrano soltanto il colore d'accento e
  il logo. Dal 30/12 il neutro è «il foglio» (§ Decise con Elia, il 30/12).

## Le pagine

| Codice | Pagina | Che cosa c'è |
|---|---|---|
| P0 | Accesso | L'email, il link inviato, «Entra», il link scaduto, l'uscita |
| P1 | Sezione | Il modulo di una sezione di una pagina del sito, con Salva |
| P2 | Raccolta | L'elenco delle voci di una raccolta e «Aggiungi una voce» |
| P3 | Voce | Il modulo di una voce, con Salva e «Togli la voce…» |
| P4 | Voce nuova | L'indirizzo e il modulo, con «Crea la voce» |
| P5 | Togliere la voce | La conferma, con «Togli la voce» e «Annulla» |
| P6 | Ingresso | Dopo «Entra»: le pagine del sito con le loro sezioni, e le raccolte con il numero delle voci |

Intorno a P1–P6 c'è la cornice: il logo e il nome del sito, il menu con «Inizio», le pagine e le
loro sezioni e le raccolte, la lingua se il sito ne ha più d'una, Pubblica ed Esci. Su schermo largo
il menu sta a sinistra, sempre aperto; sul telefono si apre da un pulsante in alto e si chiude
dopo la scelta.

Accanto al modulo di P1 e di P3 c'è il **canvas**: la sezione, o la voce, com'è sul sito, che si
aggiorna mentre si scrive (§ Il canvas di anteprima).

## I casi limite

| Codice | Quando succede | Che cosa serve | Il messaggio |
|---|---|---|---|
| CL-AC1 | Il link è scaduto o non è valido | Chiederne un altro dalla stessa pagina | «Il link è scaduto o non è valido: chiedine uno nuovo.» |
| CL-AC2 | L'email non è fra quelle ammesse | Non dire se l'indirizzo esiste | «Se questo indirizzo può entrare nel pannello, il link è in arrivo: controlla la posta.» |
| CL-CA1 | Un campo è vuoto, troppo lungo o nel formato sbagliato | L'errore sul campo, e il primo campo sbagliato a fuoco | «Il contenuto non è valido: correggi i campi segnati.» e il messaggio del campo |
| CL-CA2 | Una lista è al massimo | «Aggiungi» spento, e il massimo detto nell'etichetta | «I servizi (al massimo 3)» |
| CL-CA3 | Una regola vale per l'intera lista, come «una Hero sola», e non torna | L'errore sopra la lista, e il fuoco sul suo primo elemento, che gli sta sotto | il messaggio scritto nello schema del sito |
| CL-CA4 | Un blocco è di un tipo che il sito non ha più | Tenerlo, dirlo in cima al blocco e fermare Salva finché non lo si toglie | «Sul sito questo tipo non c’è più: toglilo, o mettine un altro al suo posto.» |
| CL-FO1 | Si salva mentre una foto, un PDF o un video si carica | Fermare il salvataggio e dire perché | «Aspetta che il file finisca di caricarsi, poi salva.» |
| CL-FO2 | La foto, il PDF o il video non si carica | Il campo torna com'era, e si può riprovare | «La foto non si è caricata: riprova.» |
| CL-FO3 | Il file scelto non è un PDF, o supera i 10 MB | Rifiutarlo prima di mandarlo, e il campo resta com'era | «Questo file non è un PDF: scegline un altro.», «Il PDF supera i 10 MB: riducilo, o scegline un altro.» |
| CL-FO4 | Il file scelto non è un video MP4, MOV o WebM, o supera i 100 MB | Rifiutarlo prima di mandarlo, e il campo resta com'era | «Questo file non è un video MP4, MOV o WebM: scegline un altro.», «Il video supera i 100 MB: riducilo, o scegline un altro.» |
| CL-AN1 | Mentre si scrive un campo non è valido | Il canvas tiene l'ultima versione buona, attenuata, e dice che cosa aspetta | «L'anteprima aspetta i campi segnati» e il campo che manca |
| CL-AN2 | Il canvas non si costruisce: il componente del sito si rompe, o il server non risponde | Il modulo funziona lo stesso; dopo Salva resta l'anteprima del sito intero | «L'anteprima qui accanto non si carica: le modifiche si salvano lo stesso.» |
| CL-SA1 | Qualcun altro ha cambiato la sezione dopo l'apertura | Tenere quanto scritto, e scegliere fra sostituire e ricaricare | il messaggio `stale` e «Ricarica la versione attuale» |
| CL-SA2 | Si salva senza aver cambiato niente | Dirlo, senza un errore | «Niente da salvare: il contenuto è identico.» |
| CL-SA3 | L'anteprima non si costruisce, o tarda | Le modifiche restano salvate; dirlo senza allarmare | `previewFailed`, `previewLate` |
| CL-PU1 | Pubblica senza niente di salvato | Dirlo, e indicare Salva | «Niente da pubblicare: salva prima una modifica.» |
| CL-PU2 | Sul sito sono cambiati gli stessi contenuti | Le modifiche restano; serve chi segue il sito | il messaggio `publishConflict` |
| CL-PU3 | Il sito non chiede la verifica prima di unire | Pubblica fermo, con il motivo per chi segue il sito | il messaggio `unprotected` |
| CL-VO1 | L'indirizzo della voce nuova è già preso o non è valido | L'errore sul campo Indirizzo | `entryExists`, `entryIdInvalid` |
| CL-VO2 | La voce è cambiata dopo l'apertura della conferma | Non toglierla, e rileggerla | il messaggio `staleRemove` |
| CL-VO3 | La raccolta non ha ancora voci | Dirlo, con «Aggiungi una voce» in evidenza | «Ancora nessuna voce.» |

Gli esiti stanno in un riquadro sopra il modulo, annunciato a chi usa un lettore di schermo: verde
per gli esiti, rosso per gli errori, con un'icona, perché il colore da solo non basta.

## I flussi «come sarà»

### FL-1 · Entrare

1. P0: chi scrive mette l'email e preme «Mandami il link» → «il link è in arrivo» (CL-AC2).
2. Apre l'email «Il link per entrare nel pannello» e preme «Entra nel pannello».
3. P0: «Entri nel pannello come …» e «Entra» → P6, la pagina d'ingresso: le pagine del sito con
   le loro sezioni, e le raccolte.
4. Da P6 una pagina → P1, la sua prima sezione; una raccolta → P2.
   - Link scaduto → CL-AC1, di nuovo il campo email.

### FL-2 · Cambiare una sezione

1. Dal menu, Homepage › «Che cosa faccio», o da P6 la riga Homepage → P1.
2. Cambia il titolo, un servizio, la foto: «Carica una foto» → «Caricamento della foto in corso…» →
   l'anteprima dell'immagine e «Foto caricata: salva le modifiche per tenerla».
   - Salva durante il caricamento → CL-FO1; caricamento fallito → CL-FO2.
   - Mentre scrive, il canvas accanto si aggiorna: «Si aggiorna…» → «Aggiornata». Un clic su un
     testo del canvas apre l'elemento e mette a fuoco il suo campo; un campo a fuoco si vede
     segnato nel canvas. Un campo non valido → CL-AN1; il canvas non si carica → CL-AN2.
3. «Salva le modifiche» → «Salvataggio in corso…», i pulsanti spenti → «Salvato.»
   - Campi sbagliati → CL-CA1; nessuna modifica → CL-SA2; sezione cambiata da altri → CL-SA1.
4. Sotto l'esito, «Anteprima in preparazione…» → «Apri l'anteprima», in una scheda nuova.
   - CL-SA3.

### FL-3 · Pubblicare

1. Da qualunque pagina, «Pubblica» → «Pubblicazione in corso…» → «Pubblicazione avviata»: il sito
   si aggiorna da solo dopo la verifica.
   - Niente di salvato → CL-PU1; conflitto → CL-PU2; verifica assente → CL-PU3.

### FL-4 · Le voci di una raccolta

1. Dal menu: Raccolte › Lavori → P2, l'elenco con titolo e indirizzo di ogni voce.
   - Nessuna voce → CL-VO3.
2. «Aggiungi una voce» → P4: Indirizzo, poi i campi → «Crea la voce» → P3, «Voce creata.»
   - CL-VO1.
3. Da P2 una voce → P3: cambia e salva come in FL-2.
4. P3, «Togli la voce…» → P5: «Togliere «…»?», con l'avviso che vale in tutte le lingue →
   «Togli la voce» → P2, «Voce tolta.»; «Annulla» → P3.
   - CL-VO2.
5. L'indirizzo di una voce che non c'è più, su P3 o P5 → P2, «La voce non c'è più.»; se è stata tolta
   mentre si scriveva, Salva resta su P3, lo dice e tiene quanto scritto.

## Le scelte del disegno

Le schermate fissano queste scelte; il codice della Milestone 2 le segue.

- **La cornice**: su schermo largo il menu a sinistra, 272 px, con il logo e il nome del sito in
  cima e chi è entrato con Esci in fondo; le pagine del sito si aprono sulle loro sezioni
  (`<details>`), e quella aperta ora ha un fondo neutro e il testo in grassetto. Sul telefono il menu è
  un foglio che si apre da sinistra e si chiude con ✕, con Esc o scegliendo una voce.
- **La barra in alto** dice dove si è (pagina e sezione, o raccolta e voce) e porta Pubblica, in
  stile Outline: l'azione principale di ogni pagina è Salva.
- **Salva sta in una barra in fondo al modulo**, ferma in basso mentre si scorre, con l'accento del
  sito e una riga su che cosa fa; sul telefono il pulsante prende tutta la larghezza.
- **Gli esiti** stanno in un riquadro del kit (Alert) sotto il titolo: verde con la spunta per gli
  esiti, rosso con la ✕ per gli errori, ambra con l'orologio per le attese, neutro con la «i» per
  le informazioni. L'anteprima si prepara e si apre in una riga sotto l'esito.
- **Gli elementi di una lista** si aprono e si chiudono (`<details>`): la riga in testa porta il
  numero, il campo `title` o `name` dell'elemento o, se è vuoto, il primo testo scritto, su due
  righe al massimo, e Sposta su, Sposta giù e Togli, con l'icona e il nome per chi non vede. Dove i
  suoi campi sono vuoti il testo è il primo scritto dentro un gruppo o un campo a più tipi, come
  quello alternativo di una foto (#93); una lista resta fuori, perché il testo della prima foto non
  dice che cos'è una galleria.
  All'apertura è aperto il primo elemento, o quelli con un errore. «Aggiungi» spento dice perché
  (CL-CA2).
- **Un elenco di blocchi**, cioè di elementi di tipo diverso, ha accanto ad «Aggiungi» un menu con i
  nomi dei tipi: l'elemento nasce in fondo, già del tipo scelto, e il menu resta su quello, per
  aggiungere più foto di fila. In testa il tipo sta fra il numero e il testo, «6 · Griglia video ·
  Social Media». Il tipo di un elemento che c'è non cambia: si toglie e se ne aggiunge un altro. In
  Figma non c'è: è nato dopo, per i casi studio (#85).
- **Un campo di un tipo fra più**, come una copertina che è una foto o un video, è un gruppo con il
  menu «Tipo» in cima, e «Nessuno» dove è facoltativo. Cambiare tipo mostra gli altri campi, e
  tornare a quello di prima ritrova quanto scritto; si salvano soltanto i campi del tipo scelto. In
  Figma non c'è (#85).
- **Una lista di opzioni fisse**, come i Filtri di un lavoro, è un gruppo di caselle.
- **Un riferimento a una voce** di una raccolta è un menu a scelta con i titoli delle voci, perché
  possono essere tante; più riferimenti sono un gruppo di caselle.
- **Sul telefono i campi scrivono a 16 px**, non a 14: sotto i 16 px Safari su iPhone ingrandisce
  la pagina quando un campo prende il fuoco.
- **I gruppi** hanno l'etichetta sopra e i campi rientrati, con una riga a sinistra.
- **Il campo immagine** mostra l'anteprima, «Carica una foto» (poi «Carica un'altra foto») e lo
  stato del caricamento accanto; l'indirizzo della foto non si mostra, resta un campo nascosto.
  Dove la foto è facoltativa c'è anche «Togli la foto», che svuota pure il testo alternativo.
- **Il campo PDF** mostra il nome del file, che è il link per aprirlo, «Carica un PDF» (poi «Carica
  un altro PDF») e sotto il limite, detto prima: «Solo PDF, al massimo 10 MB». Dove è facoltativo
  c'è anche «Togli il PDF». In Figma non c'è: è nato dopo, per i menù (#74).
- **Il campo video** è il campo immagine con un riquadro più grande, dove il video si riproduce, e
  «MP4, MOV o WebM, al massimo 100 MB» detto prima. Mentre si carica, una barra con la percentuale
  dice a che punto è; finito l'invio la barra resta senza numero, «Video inviato: manca ancora
  qualche secondo…», perché quanto manca a Cloudinary non si sa. Il lettore di schermo legge la
  barra, non ogni percentuale. In Figma non c'è: è nato dopo, per i casi studio (#86).
- **Una foto nel corpo di un documento** si aggiunge da «Inserisci una foto», sopra il testo: una
  finestra del kit (Dialog) con il campo immagine, il testo alternativo obbligatorio, «Annulla» e
  «Inserisci nel testo», che scrive la riga Markdown nel punto del cursore. In Figma non c'è: è
  nata dopo, per gli articoli con molte foto (#61).
- **Le lingue**, in un sito che ne ha più d'una, sono una fila di pulsanti sopra il titolo, e il
  titolo dice quale è aperta. Una sezione o una raccolta con un file solo per tutte le lingue non
  ha né la fila né la lingua nel titolo: le lingue stanno nel modulo.
- **Un testo tradotto** è un gruppo con un campo per lingua, affiancati dove ognuno ha almeno
  224 px: nel modulo largo sì; accanto al canvas, nella colonna da 448 px, e sul telefono uno sotto
  l'altro. In Figma non c'è: è nato dopo, per i siti con le traduzioni nello stesso file (#73).
- **L'accesso** è una scheda al centro, con il logo e il nome del sito.
- **La pagina d'ingresso, P6**, è la prima dopo «Entra» e la voce «Inizio» in cima al menu: il
  titolo «Che cosa vuoi aggiornare?», la riga su anteprima e Pubblica, poi due elenchi come quello
  delle voci di P2. In «Pagine» una riga per pagina, con il nome e sotto le sue sezioni in fila,
  che apre la prima sezione; in «Raccolte» una riga per raccolta, con il numero delle voci, che apre
  P2. Nella barra in alto c'è soltanto «Inizio», con Pubblica.
- **La conferma di P5** resta una pagina sua, che funziona senza script, disegnata come la
  finestra di conferma del kit (Alert Dialog, Destructive) al centro della cornice.
- **I testi nuovi** per `src/messages.ts`, perché chi scrive non sa che cosa sono una PR o un ramo:
  - `published`: «Pubblicazione avviata.» con «Il sito si aggiorna da solo fra qualche minuto,
    dopo la verifica.», al posto del numero della PR;
  - `linkSent`: il titolo «Il link è in arrivo: controlla la posta.» e, sotto, «Se questo
    indirizzo può entrare nel pannello, trovi il link nella posta fra qualche istante. Non c'è?
    Guarda nello spam, o chiedine un altro.»; il pulsante diventa «Mandami un altro link»;
  - la mail: il nome del sito, «Il link vale 15 minuti.», e «Se non l'hai chiesto tu, ignora questa
    email: senza il link nessuno entra.»;
  - `stale`, `publishConflict`, `unprotected`, `previewFailed`: la prima frase diventa il titolo
    dell'esito e il resto la sua descrizione;
  - nuovi: la nota di Salva («Le modifiche salvate si vedono nell'anteprima; sul sito arrivano con
    Pubblica.»), quella di «Aggiungi» spento, quella di «Togli la voce…» e il vuoto della raccolta
    («La prima voce che aggiungi compare qui e, dopo Pubblica, sul sito.»).
- **La riga sul modo di salvare** compare solo in locale, come un'etichetta sotto il titolo: la
  legge chi segue il sito. In produzione non si mostra.

## Il canvas di anteprima

Chiesto da Elia il 21/12, dopo l'approvazione delle schermate: vedere le modifiche mentre si
scrive, senza salvare e senza aspettare Vercel, e arrivare a un campo cliccando sul sito. Le
schermate stanno nella pagina Wireframe, nella sezione «Canvas · L'anteprima accanto al modulo».

**Come si vede**

- **Su schermo largo** il modulo si stringe in una colonna di 448 px che scorre da sola, con Salva
  in fondo; il resto è il canvas. In cima al canvas: «Anteprima», le larghezze Computer, Tablet e
  Telefono (schede segmentate del kit) e lo stato, «Aggiornata», «Si aggiorna…» o «Aspetta i campi
  segnati». Sotto, la sezione com'è sul sito, rimpicciolita per stare nel canvas, con la scala
  detta in una riga. Dove il file è uno per tutte le lingue, accanto alle larghezze si sceglie la
  lingua dell'anteprima, anche sul telefono (#73).
- **Sul telefono** due schede sotto la barra in alto, «Modulo» e «Anteprima»; la barra di
  salvataggio resta in fondo a tutte e due. L'anteprima è la sezione alla larghezza vera, già
  scorsa sul campo che si stava scrivendo.
- **Dal canvas al campo**: passando sopra un testo compare il suo contorno con il nome del campo
  («Titolo · servizio 2»); il clic, o il tocco, apre l'elemento della lista e mette a fuoco il
  campo, e sul telefono torna alla scheda Modulo. Al contrario, il campo a fuoco nel modulo è
  segnato nel canvas, con l'accento del sito. Da tastiera e con il lettore di schermo la strada
  resta il modulo: il canvas è una scorciatoia, e ha un titolo per chi non vede.
- **Si scrive soltanto nel modulo**: il canvas non è modificabile, perché limiti, liste e formati
  stanno nel modulo.
- **Senza JavaScript** il canvas non c'è, e P1 e P3 sono quelli di sempre.
- **L'anteprima di Vercel** resta, dopo Salva, come controllo del sito intero; il canvas mostra
  la sola sezione.

**Come funziona: la prova del 21/12**

La prova, su una copia del portfolio, ha retto:

- una route del pannello, `prerender = false`, riceve i valori del modulo, li valida con lo schema
  della sezione e rende il componente del sito con il CSS del sito: circa 6 ms;
- dalla fine della scrittura al canvas aggiornato passano circa 160 ms, con 300 ms di attesa
  dopo l'ultimo tasto;
- i testi si riconoscono senza toccare i componenti: nella sola anteprima ogni valore di testo
  porta in coda il percorso del campo in caratteri invisibili, che il canvas legge e toglie. Si
  marcano soltanto i campi di testo, mai indirizzi, scelte e immagini: le foto avranno un
  attributo nel componente;
- un clic finiva sul link che copre tutta la scheda (`after:inset-0`) invece che sul titolo: il
  canvas sceglie il testo marcato la cui area contiene il punto.

Che cosa chiede ai siti, e va nella voce della milestone:

- **ogni sezione dichiara il suo componente** in `definePanelPages`, e ogni raccolta quello della
  sua voce; il testo in Markdown di una voce si trasforma al momento;
- **la CSP della pagina del pannello**, che il sito scrive, ammette l'iframe della stessa origine
  (`frame-src 'self'`);
- **`vercel.json`** oggi vieta l'iframe a tutto il sito (`X-Frame-Options: DENY`,
  `frame-ancestors 'none'`): la route del canvas ha bisogno di un'eccezione con `SAMEORIGIN` e
  `'self'`, nel template `vetrina` e in ogni sito, come quella che c'è già per la protezione dai
  bot;
- **il canvas si aggiorna senza ricaricare l'iframe**, così non perde lo scorrimento né il segno
  del campo. Si rifà intero, invece, un elemento che ne sostituisce uno con altri attributi o senza
  una classe in comune, un video con un altro indirizzo, e uno che uno script del sito ha avvolto in
  un altro: ritoccarli lascerebbe in giro ciò che lo script aveva aggiunto (#85).

**Il canvas mostra la sola sezione**, e così resta: la pagina intera, con le altre sezioni
intorno, chiederebbe che ogni pagina del sito diventi una vista che riceve le sezioni, e il sito
intero lo mostra già l'anteprima di Vercel dopo Salva.

## Decise con Elia, il 21/12

- **Il disegno è approvato**: le schermate di P0–P5, su schermo largo e telefono, con i loro stati.
  La sera stessa Elia lo ha riaperto per il canvas di anteprima, e ha approvato anche quello:
  lo schermo largo, gli stati «Si aggiorna» e «Aspetta i campi segnati», il telefono a schede.
- **Il font resta `system-ui`**: il pannello non serve un font suo; Geist resta soltanto nel file
  Figma, che è il kit.
- **Il canvas mostra la sola sezione**, anche in futuro, e dopo «Entra» si arriva alla pagina
  d'ingresso P6, con «Inizio» in cima al menu: Elia ha approvato le due schermate, su schermo largo
  e sul telefono.
- **«Bozza» nell'elenco delle voci**: accanto alle voci con il campo `draft` vero, dove lo schema
  della raccolta lo ha, un'etichetta «Bozza»; entra nella 2.3.
- **«Togli la foto»**, che in Figma non c'è: con l'indirizzo nascosto una foto facoltativa non si
  potrebbe più togliere.
- **La mail non dice più «una volta sola»**, e l'elenco delle voci non dice più «nell'ordine del
  sito»: il link si riapre finché non scade, e il pannello elenca le voci per indirizzo.
- **Dove il contrasto non bastava il codice si scosta da Figma**: con un accento chiaro il contorno
  del focus e la voce aperta del menu passano al nero, e «Togli la voce», nella conferma, è di un
  rosso più scuro.
- **Nel canvas il campo si chiama «Titolo · elemento 2»** e non «Titolo · servizio 2»: lo schema non
  ha il singolare della lista. Per lo stesso motivo sul telefono lo stato dice «Aggiornata» senza
  l'elemento a cui è scorsa, che si legge già nel nome del campo segnato.
- **Modulo e canvas stanno affiancati da 1152 px**: sotto, le due schede del telefono valgono anche
  per un tablet, perché accanto al menu e al modulo l'anteprima sarebbe troppo stretta.
- **Il Markdown del canvas lo trasforma `marked`**, una dipendenza nuova: quello di Astro è un modulo
  nativo che il pacchetto non raggiunge, e l'anteprima di Vercel resta il controllo fedele.
- **Dopo CL-VO2** si torna alla voce, con l'avviso in cima, e non alla conferma: è lì che si rilegge.

## Decise con Elia, il 30/12

L'aspetto definitivo si approva nel prodotto, una sezione alla volta, su un esempio fisso: una copia
del portfolio con il pannello del ramo, l'accesso di prova e Pubblica come in produzione.

- **La direzione è «il foglio»**, scelta fra tre montate sull'esempio dopo che alla prima pagina
  l'aspetto era parso ancora quello dei wireframe: è la stessa dell'interfaccia del sistema di
  lavoro. Carta calda con i neutri del portfolio, niente riquadri né linee: separa lo spazio, e le
  righe degli elenchi si accendono al passaggio. Le linee restano solo sui piani che stanno sopra
  la pagina, come la conferma di «Togli la voce».
- **Il titolo è grande**, 30 px, e i gruppi hanno un'etichetta piccola in maiuscolo.
- **I campi sono pieni e senza contorno**, i pulsanti tondi. Un elemento di una lista è un piano
  più scuro della pagina, e i suoi campi tornano del colore della pagina.
- **L'accento del sito** resta sul segno del sito, sull'azione principale, sul focus e sul campo
  segnato nel canvas. La voce aperta del menu è neutra; senza un accento il pannello usa
  l'inchiostro della pagina.
- **Chiaro e scuro secondo il tema del sistema.** Nello scuro l'accento del sito si schiarisce
  tenendo la sua tinta, e il logo resta su una piastra bianca.
- **Le barre di scorrimento** hanno i colori della carta e sono sottili nel menu e nel modulo:
  quelle grigie del sistema stonavano.
- **«Torna a…»** sta allineato al titolo, non rientrato come un pulsante.
- **Il tipo del blocco da aggiungere** è un menu tondo, alto quanto «Aggiungi» che gli sta accanto.
- **Il canvas accanto al modulo** sta su un piano più scuro della pagina, senza righe; l'avviso
  «non si carica» lì torna del colore della pagina. Sotto la soglia, a schede, resta sulla pagina.
- **La cornice del canvas ha il fondo bianco** di una pagina senza un colore suo: un sito che non
  dà un fondo alla pagina si vede come nel browser, non sul piano del pannello.
- **Il campo segnato nel canvas ha due fili**, l'accento e attorno il suo colore di contrasto:
  sta sopra il sito, e un accento chiaro su un sito chiaro da solo non si vedeva.

Guardate e approvate, il 30/12: l'accesso e l'ingresso, le pagine e le raccolte, i campi del
modulo, la pubblicazione e il canvas di anteprima, su schermo largo e sul telefono, in chiaro e in
scuro, con l'accento di default e con uno chiaro.
