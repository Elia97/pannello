export const canvasMessages = {
  canvas: 'Anteprima',
  canvasForm: 'Modulo',
  canvasTabs: 'Che cosa si vede',
  canvasWidths: 'Larghezza dell’anteprima',
  canvasLanguage: 'Lingua dell’anteprima',
  canvasDevices: { computer: 'Computer', tablet: 'Tablet', phone: 'Telefono' },
  canvasStates: {
    updating: 'Si aggiorna…',
    ready: 'Aggiornata',
    waiting: 'Aspetta i campi segnati',
    failed: 'Non si carica',
  },
  canvasFrame: 'Anteprima della sezione',
  canvasCaption: (
    place: string,
    kind: string | undefined,
    device: 'computer' | 'tablet' | 'phone',
    percent: number,
  ) => {
    const where = { computer: 'sul computer', tablet: 'sul tablet', phone: 'sul telefono' }[device]
    const scale = percent < 100 ? `, al ${percent}%` : ''
    return `${place} — ${kind === 'entry' ? 'la voce' : 'la sezione'} com’è ${where}${scale}`
  },
  canvasHint:
    'Passa sopra un testo e cliccalo: il modulo apre l’elemento e va al suo campo. Il campo a fuoco nel modulo si vede segnato qui.',
  canvasHintTouch: 'Tocca un testo: torni alla scheda Modulo, sul suo campo.',
  canvasTap: (label: string) => `${label} — tocca per modificare`,
  canvasItem: (position: number) => `elemento ${position}`,
  canvasWaitingTitle: 'L’anteprima aspetta i campi segnati',
  canvasWaiting: (label: string, error: string, shown: boolean) =>
    `${label ? `«${label}»: ${error}` : 'Un campo non è valido.'} ${
      shown
        ? 'Qui sotto c’è l’ultima versione buona: si aggiorna appena lo sistemi.'
        : 'L’anteprima compare appena lo sistemi.'
    }`,
  canvasFailed: 'L’anteprima qui accanto non si carica: le modifiche si salvano lo stesso.',
} as const
