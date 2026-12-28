export const connectorMessages = {
  connectTitle: 'Collega Claude',
  connectIntro: (email: string) => `Claude entra in questo pannello come ${email}.`,
  connectSignIn:
    'Per collegare Claude entra prima nel pannello. Scrivi la tua email: ti mandiamo un link valido 15 minuti. Aprilo in questo browser.',
  connectClient: 'Chi chiede',
  connectReturn: 'Dove torna',
  connectScopeTitle: 'Che cosa potrà fare',
  connectScope: ['Vedere quali pagine, sezioni e voci ci sono nel sito, comprese le bozze.'],
  connectLimits: 'Non può leggere i testi, cambiarli o pubblicare. Il collegamento scade dopo 90 giorni.',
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
    'I contenuti di un sito, dal suo pannello. Parti da list_content per sapere quali pagine, sezioni, raccolte e voci ci sono. Per ora si può soltanto vedere che cosa c’è: per leggere o cambiare un testo serve una persona, nel pannello.',
  listContentTitle: 'Che cosa c’è nel sito',
  listContentDescription:
    'Elenca i contenuti del sito: le pagine con le loro sezioni, le raccolte con le loro voci, e le lingue. Di una voce, languages dice in quali lingue esiste; draft è true se è una bozza ovunque, oppure l’elenco delle lingue in cui lo è, e manca se non è una bozza. singleFile vuol dire che le traduzioni stanno nello stesso contenuto.',
} as const
