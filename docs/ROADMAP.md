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
| 1 | Il pannello per i siti | nelle 8 della Milestone 1 di `vetrina` | 🟡 seeded |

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
- [ ] Il link firmato, a scadenza breve, e la pagina con «Entra» che lo scambia con la sessione
- [ ] La sessione in un cookie firmato, `HttpOnly` e `Secure`, con la sua scadenza e l'uscita
- [ ] Pagina e Action del pannello rispondono solo a una sessione valida, in locale anche da loopback
- [ ] La stessa risposta per un indirizzo ammesso e per uno che non lo è, perché la pagina non dica chi può entrare

### 1.3 feat(panel): i moduli di tutte le sezioni

dipende da: 1.1

Ogni sezione è un singleton raggruppato per pagina, e in un sito con più lingue uno per sezione e per
lingua. Oggi il registro è un elenco piatto di sezioni e il menu le mostra in fila; un errore dello
schema torna come un messaggio solo in cima, e la pagina si ricarica dall'archivio perdendo quanto
scritto.

Checklist:
- [ ] Il registro con la pagina e la lingua di ogni sezione, nella forma che `gen:section` di officina scrive, senza elenchi tenuti a mano
- [ ] Il menu raggruppato per pagina, e la lingua da scegliere dove ce n'è più di una
- [ ] Gli errori dello schema in italiano, sul campo che li ha, e il modulo che tiene quanto scritto

### 1.4 feat(panel): le immagini su Cloudinary con l'upload firmato

dipende da: 1.1, 1.2, 1.3

Un campo immagine carica la foto sull'account Cloudinary del committente, con la firma da una rotta
del sito per chi ha fatto l'accesso; il sito le serve da Cloudinary.

Il pacchetto esporta lo schema dell'immagine — l'indirizzo Cloudinary, e il testo alternativo dove
lo schema lo prevede: un'immagine sì, uno sfondo no —, e il template lo usa al posto di `image()`
di Astro, che accetta solo file locali e che il generatore dei campi non riconosce. Oggi il campo
immagine è un testo con il percorso.

Checklist:
- [ ] Lo schema dell'immagine esportato dal pacchetto, con e senza testo alternativo
- [ ] La rotta che firma l'upload, solo con una sessione valida
- [ ] Il campo con il caricamento, l'anteprima e il testo alternativo obbligatorio dove lo schema lo ha

### 1.5 feat(panel): l'anteprima e le salvaguardie di Salva e Pubblica

dipende da: 1.1, 1.2, 1.3

Salva scrive già sul ramo `content/` e Pubblica apre già la PR con l'unione automatica; una
versione superata torna già come conflitto, ma chiede di rifare la modifica. Questa voce aggiunge
ciò che manca perché chi scrive veda e non perda niente. L'anteprima si legge dallo stato del
deploy che Vercel scrive su GitHub per il commit, con la GitHub App del sito e senza un token di
Vercel: il permesso in lettura che serve all'App va nel README.

Checklist:
- [ ] L'anteprima di Vercel del ramo dopo il salvataggio
- [ ] Lo stato di attesa su Salva e Pubblica, che durano secondi
- [ ] Pubblica rifiuta se il ramo principale non ha il controllo `ci` obbligatorio, perché senza regole l'unione automatica unisce subito
- [ ] Un salvataggio su una versione superata chiede di ricaricare, con il modulo della 1.3 che tiene quanto scritto

### 1.7 feat(panel): le voci delle collection

dipende da: 1.1, 1.2, 1.3

Le voci delle collection si aggiungono, si modificano e si tolgono, con l'indirizzo fissato alla
creazione. Oggi l'archivio sa soltanto leggere e riscrivere un file che esiste: creare e togliere
sono nuovi, in locale e con GitHub.

Checklist:
- [ ] Il registro delle collection, nella forma che `gen:collection` di officina scrive
- [ ] L'elenco delle voci di una collection, e la voce nuova con l'indirizzo che non cambia dopo
- [ ] Creare e togliere un file nell'archivio locale e in quello GitHub, con la stessa protezione dalle versioni superate
- [ ] Togliere una voce chiede conferma

Sovrapposizioni: la 1.3 e la 1.4 toccano lo stesso generatore dei campi, che la 1.4 estende con il
campo immagine; la 1.3 e la 1.5 lo stesso ritorno del modulo dopo un errore; la 1.3 e la 1.7 il
registro e il menu; la 1.2, la 1.4, la 1.5 e la 1.7 lo stesso controllo della sessione sulle Action.
