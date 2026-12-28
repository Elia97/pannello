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
  ],
  connectLimits: 'Non può cambiare i testi o pubblicare. Il collegamento scade dopo 90 giorni.',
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
    'I contenuti di un sito, dal suo pannello. Parti da list_content per sapere quali pagine, sezioni, raccolte e voci ci sono, poi leggi con read_content quelli che servono. Per ora si può soltanto leggere: per cambiare un testo serve una persona, nel pannello.',
  listContentTitle: 'Che cosa c’è nel sito',
  listContentDescription:
    'Elenca i contenuti del sito: le pagine con le loro sezioni, le raccolte con le loro voci, e le lingue. Di una voce, languages dice in quali lingue esiste; draft è true se è una bozza ovunque, oppure l’elenco delle lingue in cui lo è, e manca se non è una bozza. singleFile vuol dire che le traduzioni stanno nello stesso contenuto.',
  readContentTitle: 'Leggi i contenuti',
  readContentDescription: [
    'Legge una o più sezioni o voci in una lingua, con ciò che ogni campo accetta.',
    'Di ogni contenuto dà values, i valori come sono nel file; body, il testo in Markdown delle voci che ne hanno uno; sha, la versione letta; schema, il numero della sua descrizione in schemas. Un campo che manca da values non è scritto nel file, e vale il suo defaultValue se c’è. singleFile vuol dire che i valori portano tutte le lingue insieme.',
    'unpublished è true quando ci sono modifiche salvate e non ancora pubblicate: i contenuti letti le comprendono, il sito pubblico no.',
    'In schemas, fields descrive i campi: etichetta, aiuto, se è obbligatorio, limiti, default. references elenca, per raccolta, le voci che un riferimento può indicare: un id che non è lì non c’è più.',
    'I tipi di campo, in kind: fixed ha sempre lo stesso valore; text e textarea sono un testo, lines un testo o un elenco di testi; image, pdf e video l’indirizzo di un file; date un giorno, AAAA-MM-GG; toggle true o false; choice una delle options e choices un elenco di options, con in names il nome di ciascuna; reference l’id di una voce e references un elenco di id; group un oggetto; sequence un elenco di lunghezza fissa; union un oggetto, con il tipo scritto nel campo che discriminator nomina; list un elenco, di valori semplici se scalar è true.',
  ].join('\n'),
  readContentContents:
    'Che cosa leggere, con gli id di list_content: page e section per una sezione, collection ed entry per una voce.',
  readContentLang: 'La lingua, fra quelle di list_content. Senza, quella di default del sito.',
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
