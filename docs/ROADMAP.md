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
| 1 | Il pannello per i siti | nelle 8 della Milestone 1 di `vetrina` | 🔲 da seminare |

## Milestone 1 — Il pannello per i siti

**Fonte:** la Milestone 1 di `vetrina`, «Il pannello dei contenuti» (Elia97/vetrina#291)

Il pacchetto, nato dal codice della sonda, ha il modulo dallo schema, la riscrittura del YAML, gli
archivi locale e GitHub, la pagina e le Action. Queste voci lo portano a ciò che il template aspetta
per la sua 1.6 (Elia97/vetrina#292), che dipende dalla 1.3, dalla 1.4 e dalla 1.5. I numeri sono
quelli della roadmap di `vetrina`, perché le dipendenze della 1.6 li nominano così.

### 1.2 feat(panel): l'accesso con il link via email

dipende da: 1.1

Chi scrive mette la sua email e riceve da Brevo un link valido pochi minuti; gli indirizzi ammessi
stanno in una variabile d'ambiente del sito, senza database né password.

Checklist:
- [ ] Il link firmato, a scadenza breve e a uso singolo, e la sessione in un cookie firmato
- [ ] Pagina e Action del pannello rispondono solo a una sessione valida, in locale anche da loopback
- [ ] La pagina del pannello porta `noindex`

### 1.3 feat(panel): i moduli di tutte le sezioni e delle collection

dipende da: 1.1

Ogni sezione è un singleton raggruppato per pagina, e in un sito con più lingue uno per sezione e per
lingua; le voci delle collection si aggiungono con l'indirizzo fissato alla creazione.

Checklist:
- [ ] Il registro delle sezioni ricavato dagli schemi, senza elenchi a mano
- [ ] Gli errori dello schema in italiano, sul campo che li ha, e il modulo che tiene quanto scritto
- [ ] Le voci delle collection: creare, modificare, togliere, con l'indirizzo che non cambia dopo

### 1.4 feat(panel): le immagini su Cloudinary con l'upload firmato

dipende da: 1.1, 1.2, 1.3

Un campo immagine carica la foto sull'account Cloudinary del committente, con la firma da una rotta
del sito per chi ha fatto l'accesso; il sito le serve da Cloudinary.

Checklist:
- [ ] La rotta che firma l'upload, solo con una sessione valida
- [ ] Il campo con l'anteprima e il testo alternativo obbligatorio

### 1.5 feat(panel): Salva sul ramo content/ e Pubblica con l'unione automatica

dipende da: 1.1, 1.2

Salva scrive sul ramo `content/` e mostra l'anteprima di Vercel del ramo; Pubblica apre la PR con
l'unione automatica.

Checklist:
- [ ] L'anteprima di Vercel del ramo dopo il salvataggio
- [ ] Lo stato di attesa su Salva e Pubblica, che durano secondi
- [ ] Pubblica rifiuta se il ramo principale non ha il controllo `ci` obbligatorio, perché senza regole l'unione automatica unisce subito
- [ ] Un salvataggio su una versione superata chiede di ricaricare, senza perdere il lavoro

Sovrapposizioni: la 1.3 e la 1.4 toccano lo stesso generatore dei campi, che la 1.4 estende con il
campo immagine; la 1.2, la 1.4 e la 1.5 lo stesso controllo della sessione sulle Action.
