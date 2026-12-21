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
  script aggiunge l'attesa, le liste, l'anteprima e il caricamento delle foto.
- **L'aspetto è neutro e uguale per ogni sito**; del sito entrano soltanto il colore d'accento e
  il logo.

## Le pagine

| Codice | Pagina | Che cosa c'è |
|---|---|---|
| P0 | Accesso | L'email, il link inviato, «Entra», il link scaduto, l'uscita |
| P1 | Sezione | Il modulo di una sezione di una pagina del sito, con Salva |
| P2 | Raccolta | L'elenco delle voci di una raccolta e «Aggiungi una voce» |
| P3 | Voce | Il modulo di una voce, con Salva e «Togli la voce…» |
| P4 | Voce nuova | L'indirizzo e il modulo, con «Crea la voce» |
| P5 | Togliere la voce | La conferma, con «Togli la voce» e «Annulla» |

Intorno a P1–P5 c'è la cornice: il logo e il nome del sito, il menu con le pagine e le loro
sezioni e con le raccolte, la lingua se il sito ne ha più d'una, Pubblica ed Esci. Su schermo largo
il menu sta a sinistra, sempre aperto; sul telefono si apre da un pulsante in alto e si chiude
dopo la scelta.

## I casi limite

| Codice | Quando succede | Che cosa serve | Il messaggio |
|---|---|---|---|
| CL-AC1 | Il link è scaduto o già usato | Chiederne un altro dalla stessa pagina | «Il link è scaduto o non è valido: chiedine uno nuovo.» |
| CL-AC2 | L'email non è fra quelle ammesse | Non dire se l'indirizzo esiste | «Se questo indirizzo può entrare nel pannello, il link è in arrivo: controlla la posta.» |
| CL-CA1 | Un campo è vuoto, troppo lungo o nel formato sbagliato | L'errore sul campo, e il primo campo sbagliato a fuoco | «Il contenuto non è valido: correggi i campi segnati.» e il messaggio del campo |
| CL-CA2 | Una lista è al massimo | «Aggiungi» spento, e il massimo detto nell'etichetta | «I servizi (al massimo 3)» |
| CL-FO1 | Si salva mentre una foto si carica | Fermare il salvataggio e dire perché | «Aspetta che la foto finisca di caricarsi, poi salva.» |
| CL-FO2 | La foto non si carica | Il campo torna com'era, e si può riprovare | «La foto non si è caricata: riprova.» |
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
3. P0: «Entri nel pannello come …» e «Entra» → P1, la prima sezione della prima pagina.
   - Link scaduto → CL-AC1, di nuovo il campo email.

### FL-2 · Cambiare una sezione

1. Dal menu: Homepage › «Che cosa faccio» → P1.
2. Cambia il titolo, un servizio, la foto: «Carica una foto» → «Caricamento della foto in corso…» →
   l'anteprima dell'immagine e «Foto caricata: salva le modifiche per tenerla».
   - Salva durante il caricamento → CL-FO1; caricamento fallito → CL-FO2.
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

## Le scelte del disegno

Le schermate fissano queste scelte; il codice della Milestone 2 le segue.

- **La cornice**: su schermo largo il menu a sinistra, 264 px, con il logo e il nome del sito in
  cima e chi è entrato con Esci in fondo; le pagine del sito si aprono sulle loro sezioni
  (`<details>`), e quella aperta ora ha lo sfondo e il testo dell'accento. Sul telefono il menu è
  un foglio che si apre da sinistra e si chiude con ✕, con Esc o scegliendo una voce.
- **La barra in alto** dice dove si è (pagina e sezione, o raccolta e voce) e porta Pubblica, in
  stile Outline: l'azione principale di ogni pagina è Salva.
- **Salva sta in una barra in fondo al modulo**, ferma in basso mentre si scorre, con l'accento del
  sito e una riga su che cosa fa; sul telefono il pulsante prende tutta la larghezza.
- **Gli esiti** stanno in un riquadro del kit (Alert) sotto il titolo: verde con la spunta per gli
  esiti, rosso con la ✕ per gli errori, ambra con l'orologio per le attese, neutro con la «i» per
  le informazioni. L'anteprima si prepara e si apre in una riga sotto l'esito.
- **Gli elementi di una lista** si aprono e si chiudono (`<details>`): la riga in testa porta il
  numero, il primo campo di testo e Sposta su, Sposta giù e Togli, con l'icona e il nome per chi
  non vede. «Aggiungi» spento dice perché (CL-CA2).
- **I gruppi** hanno l'etichetta sopra e i campi rientrati, con una riga a sinistra.
- **Il campo immagine** mostra l'anteprima, «Carica una foto» (poi «Carica un'altra foto») e lo
  stato del caricamento accanto; l'indirizzo della foto non si mostra, resta un campo nascosto.
- **Le lingue**, in un sito che ne ha più d'una, sono una fila di pulsanti sopra il titolo, e il
  titolo dice quale è aperta.
- **L'accesso** è una scheda al centro, con il logo e il nome del sito.
- **La conferma di P5** resta una pagina sua, che funziona senza script, disegnata come la
  finestra di conferma del kit (Alert Dialog, Destructive) al centro della cornice.
- **I testi nuovi** per `src/messages.ts`, perché chi scrive non sa che cosa sono una PR o un ramo:
  - `published`: «Pubblicazione avviata.» con «Il sito si aggiorna da solo fra qualche minuto,
    dopo la verifica.», al posto del numero della PR;
  - `linkSent`: il titolo «Il link è in arrivo: controlla la posta.» e, sotto, «Se questo
    indirizzo può entrare nel pannello, trovi il link nella posta fra qualche istante. Non c'è?
    Guarda nello spam, o chiedine un altro.»; il pulsante diventa «Mandami un altro link»;
  - `mailBody`: il nome del sito, «Il link vale 15 minuti e una volta sola», e «Se non l'hai
    chiesto tu, ignora questa email: senza il link nessuno entra.»;
  - `stale`, `publishConflict`, `unprotected`, `previewFailed`: la prima frase diventa il titolo
    dell'esito e il resto la sua descrizione;
  - nuovi: la nota di Salva («Le modifiche salvate si vedono nell'anteprima; sul sito arrivano con
    Pubblica.»), quella di «Aggiungi» spento, quella di «Togli la voce…» e il vuoto della raccolta
    («La prima voce che aggiungi compare qui e, dopo Pubblica, sul sito.»).
- **La riga sul modo di salvare** compare solo in locale, come un'etichetta sotto il titolo: la
  legge chi segue il sito. In produzione non si mostra.

## Decise con Elia, il 21/12

- **Il disegno è approvato**: le schermate di P0–P5, su schermo largo e telefono, con i loro stati.
- **Il font resta `system-ui`**: il pannello non serve un font suo; Geist resta soltanto nel file
  Figma, che è il kit.
- **«Bozza» nell'elenco delle voci**: accanto alle voci con il campo `draft` vero, dove lo schema
  della raccolta lo ha, un'etichetta «Bozza»; entra nella 2.3.
