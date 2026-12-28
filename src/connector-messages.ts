function listed(what: string, ids: string[]): string {
  return ids.length === 0 ? 'Il sito non ne ha.' : `${what}: ${ids.join(', ')}.`
}

function inLanguage(lang: string | undefined): string {
  return lang === undefined ? '' : ` in «${lang}»`
}

export const connectorMessages = {
  connectTitle: 'Collega Claude',
  connectIntro: (email: string) => `Claude entra in questo pannello come ${email}.`,
  connectSignIn:
    'Per collegare Claude entra prima nel pannello. Scrivi la tua email: ti mandiamo un link valido 15 minuti. Aprilo in questo browser.',
  connectClient: 'Chi chiede',
  connectReturn: 'Dove torna',
  connectScopeTitle: 'Che cosa potrà fare',
  connectScope: [
    'Vedere quali pagine, sezioni e voci ci sono nel sito.',
    'Leggere i contenuti, comprese le bozze e le modifiche non ancora pubblicate.',
    'Salvare modifiche ai contenuti e creare voci nuove.',
  ],
  connectLimits:
    'Non può pubblicare né togliere una voce: lo fa soltanto una persona, nel pannello. Il collegamento scade dopo 90 giorni.',
  connectLocal:
    'Il ritorno è su questo computer. Autorizza solo se hai appena avviato tu il collegamento da qui, per esempio da Claude Code.',
  connectAllow: 'Autorizza',
  connectDeny: 'Annulla',
  connectRefusedTitle: 'Il collegamento non parte',
  connectRefused:
    'Questa richiesta non si riconosce come una richiesta di Claude. Torna in Claude e ripeti il collegamento da lì.',
  connectGranted: 'Claude è autorizzato. Fra un istante torni a Claude.',
  connectStopped: 'Claude non è stato collegato. Fra un istante torni a Claude.',
  connectBack: 'Torna a Claude',
  connectorTrailingSlash:
    "Con trailingSlash: 'always' il connettore per Claude non si collega: i suoi indirizzi non hanno la barra in fondo.",
  connectorInstructions:
    'I contenuti di un sito, dal suo pannello. Parti da list_content per sapere quali pagine, sezioni, raccolte e voci ci sono, leggi con read_content quelli che servono, e salva con save_content le modifiche e le voci nuove. Ciò che salvi non è ancora sul sito pubblico: preview_status dà l’anteprima, e pubblica soltanto una persona, dal pannello. Anche togliere una voce o caricare una foto si fa nel pannello.',
  listContentTitle: 'Che cosa c’è nel sito',
  listContentDescription:
    'Elenca i contenuti del sito: le pagine con le loro sezioni, le raccolte con le loro voci, e le lingue. Di una voce, languages dice in quali lingue esiste; draft è true se è una bozza ovunque, oppure l’elenco delle lingue in cui lo è, e manca se non è una bozza. singleFile vuol dire che le traduzioni stanno nello stesso contenuto.',
  readContentTitle: 'Leggi i contenuti',
  readContentDescription: [
    'Legge una o più sezioni o voci in una lingua, con ciò che ogni campo accetta. Con collection da sola dà soltanto i campi di una raccolta, per scrivere una voce nuova.',
    'Di ogni contenuto dà values, i valori come sono nel file; body, il testo in Markdown delle voci che ne hanno uno; sha, la versione letta; schema, il numero della sua descrizione in schemas. Un campo che manca da values non è scritto nel file, e vale il suo defaultValue se c’è. singleFile vuol dire che i valori portano tutte le lingue insieme.',
    'unpublished è true quando ci sono modifiche salvate e non ancora pubblicate: i contenuti letti le comprendono, il sito pubblico no.',
    'In schemas, fields descrive i campi: etichetta, aiuto, se è obbligatorio, limiti, default. references elenca, per raccolta, le voci che un riferimento può indicare: un id che non è lì non c’è più.',
    'I tipi di campo, in kind: fixed ha sempre lo stesso valore; text e textarea sono un testo, lines un testo o un elenco di testi; image, pdf e video l’indirizzo di un file; date un giorno, AAAA-MM-GG; toggle true o false; choice una delle options e choices un elenco di options, con in names il nome di ciascuna; reference l’id di una voce e references un elenco di id; group un oggetto; sequence un elenco di lunghezza fissa; union un oggetto, con il tipo scritto nel campo che discriminator nomina; list un elenco, di valori semplici se scalar è true.',
  ].join('\n'),
  readContentContents:
    'Che cosa leggere, con gli id di list_content: page e section per una sezione, collection ed entry per una voce, collection da sola per i campi di una raccolta.',
  readContentLang: 'La lingua, fra quelle di list_content. Senza, quella di default del sito.',
  saveContentTitle: 'Salva le modifiche e le voci nuove',
  saveContentDescription: [
    'Salva insieme fino a 20 contenuti: modifiche a sezioni e voci, e voci nuove. O si salvano tutti o nessuno: se qualcosa non va, l’errore dice per ogni contenuto quali campi correggere. Metti in una chiamata sola le modifiche che vanno insieme, perché ogni salvataggio costruisce un’anteprima del sito.',
    'Prima leggi con read_content: dà lo sha da rimandare e i campi con ciò che accettano. In values vanno soltanto le chiavi che cambiano: quelle che non mandi restano come sono, anche dentro un oggetto. Un elenco invece si sostituisce intero: rimandalo con tutti i suoi elementi. Se cambi il tipo di un blocco, manda tutti i campi del tipo nuovo: quelli di prima si tolgono. null, o un testo vuoto, toglie un campo facoltativo o lo riporta al suo defaultValue.',
    'Una voce nuova si crea con create, e nasce in tutte le lingue del sito con gli stessi valori: per tradurla, salva poi le altre lingue con gli sha che ricevi. Un riferimento può indicare soltanto voci già salvate.',
    'Le foto, i PDF e i video non si caricano da qui: riusa gli indirizzi che sono già nei contenuti del sito.',
    'Il salvataggio non cambia il sito pubblico: pubblica soltanto una persona, con il pulsante Pubblica nel pannello, all’indirizzo che la risposta dà in panel. Nella risposta changed è false se il contenuto era già così, e sha è la versione nuova; shas, di una voce nuova, quella di ogni lingua.',
  ].join('\n'),
  saveContentContents:
    'Che cosa salvare: page e section per una sezione, collection ed entry per una voce. Con sha si modifica ciò che c’è, con create si crea una voce.',
  saveContentLang:
    'La lingua del contenuto, fra quelle di list_content. Senza, quella di default del sito. Di una voce nuova dice in quale lingua sono scritti i riferimenti.',
  saveContentSha: 'Per una modifica: lo sha che read_content ha dato per questo contenuto, in questa lingua.',
  saveContentCreate:
    'Per una voce nuova: true. L’indirizzo, in entry, ha lettere minuscole, cifre e trattini, come servizi-web, e poi non cambia.',
  saveContentValues: 'I campi da cambiare, per chiave; di una voce nuova, tutti quelli che servono.',
  saveContentBody: 'Il testo in Markdown, intero, per le voci che ne hanno uno. Senza, resta com’è.',
  previewStatusTitle: 'A che punto è l’anteprima',
  previewStatusDescription:
    'Dice a che punto è l’anteprima delle modifiche salvate e non ancora pubblicate. state è ready quando è pronta, con il suo indirizzo in url; pending mentre si costruisce, di solito per qualche minuto; failed se non si è costruita: le modifiche restano salvate, ma serve chi segue il sito; none se non c’è niente da pubblicare, o se il sito è in sviluppo locale. In panel c’è l’indirizzo del pannello, dove una persona pubblica.',
  claudeCommit: (files: string[]) =>
    files.length === 1
      ? `fix(content): ${files[0]} salvato da Claude`
      : `fix(content): ${files.length} file salvati da Claude\n\n${files.map((file) => `- ${file}`).join('\n')}`,
  contentName: (id: string, lang: string | undefined) => `${id}${inLanguage(lang)}`,
  nothingSaved: 'Non è stato salvato niente.',
  contentAt: (position: number) => `Il contenuto ${position} della richiesta`,
  shaOrCreate:
    'serve lo sha di read_content per modificare ciò che c’è, oppure create per una voce nuova, non tutti e due.',
  onlyEntriesAreNew: 'Con create si crea una voce, e si indica con collection ed entry: le sezioni ci sono già tutte.',
  noBody: 'non ha un testo in Markdown, ripeti la richiesta senza body.',
  wrongFields: 'questi campi sono da correggere.',
  unreadableFile: (file: string) =>
    `Il file «${file}» non si legge, perché il suo YAML non è valido. Ripetere la richiesta non serve: lo corregge una persona, nel repository del sito.`,
  staleContent: 'è cambiato dopo la lettura. Rileggilo con read_content, e rifai la modifica con lo sha nuovo.',
  staleCreation: 'nel frattempo il sito è cambiato. Ripeti la richiesta.',
  entryTaken: 'questa voce c’è già. Scegli un altro indirizzo, oppure leggila e modificala con il suo sha.',
  repeatedContent: 'è due volte nella richiesta. Unisci le sue modifiche in un contenuto solo.',
  wholeContent: 'tutto il contenuto',
  unclearAddress: 'Ogni contenuto si indica con page e section, oppure con collection ed entry.',
  noLanguages: 'Il sito ha una lingua sola: ripeti la richiesta senza lang.',
  unknownLanguage: (lang: string, all: readonly string[]) =>
    `La lingua «${lang}» non c’è. Le lingue del sito: ${all.join(', ')}.`,
  unknownPage: (page: string, all: string[]) => `La pagina «${page}» non c’è. ${listed('Le pagine', all)}`,
  unknownSection: (page: string, section: string, all: string[]) =>
    `Nella pagina «${page}» la sezione «${section}» non c’è. ${listed('Le sue sezioni', all)}`,
  unwrittenSection: (page: string, section: string, lang: string | undefined) =>
    `La sezione «${section}» della pagina «${page}» non ha ancora un contenuto${inLanguage(lang)}: chiedine un’altra${lang === undefined ? '' : ', o un’altra lingua'}.`,
  unknownCollection: (collection: string, all: string[]) =>
    `La raccolta «${collection}» non c’è. ${listed('Le raccolte', all)}`,
  unknownEntry: (collection: string, entry: string, lang: string | undefined) =>
    `Nella raccolta «${collection}» la voce «${entry}» non c’è${inLanguage(lang)}: list_content dice quali voci ci sono, e in quali lingue.`,
  resultTooLong: (asked: number, fitting: number) =>
    asked === 1
      ? 'Questo contenuto da solo supera ciò che Claude può ricevere: si legge e si cambia nel pannello.'
      : `Il risultato supera ciò che Claude può ricevere: chiedi meno contenuti per volta, circa ${fitting}.`,
} as const
