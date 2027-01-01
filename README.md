# Ping pong

App dei consigli sulle partite di Setka Cup e, a parte e solo di prova, di Liga Pro: favoriti solidi da mettere in una bolletta da 2 o 3, con la percentuale prevista e quanto sono riusciti davvero i consigli simili.

Indirizzo: https://sbarbaorama.github.io/pingpong_app/

**La regola è in prova.** Sui dati passati (31 luglio - 1 dicembre 2026) le bollette da 2 sono uscite il 53% delle volte e hanno reso il -5,4%. L'avviso resta in cima all'app finché non ci sono almeno 1.000 partite valutate con quote registrate prima dell'inizio e un rendimento sopra lo zero anche nel caso peggiore dell'intervallo al 90%.

## Come funziona

La VM calcola i consigli (`consigli.py` nel repository `pingpong`) e li scrive in `consigli.json` nel repository privato `pingpong_dati`. L'app è una pagina statica che lo legge ogni 2 minuti con un token GitHub. Le giocate che segni vanno in `registro.json`, nello stesso repository privato, e sono uguali su tutti i dispositivi. Il token resta nel browser: qui c'è solo il codice.

- I consigli spariscono se le quote hanno più di 50 minuti e quando la partita inizia.
- Un favorito entra in lista con almeno il 65% previsto e quota di almeno 1,20. È «in forma» con almeno 4 vittorie nelle ultime 5, «più riposato» se nelle ultime 24 ore ha giocato meno dell'avversario.
- I due campionati non si mescolano: consigli, bolletta, registro, rendimento e classifica sono sempre di quello scelto in alto. In Liga Pro il modello è troppo ottimista (72% previsto, 65% riuscito nei dati passati), quindi le giocate si segnano senza puntata e non vanno sul canale Telegram.
- All'apertura la bolletta è vuota. Scegli le partite spuntandole nella lista, oppure tocca «Da 2» o «Da 3» per quella consigliata: prima chi è in forma, poi il più probabile. Un secondo tocco la svuota.
- «Consigli simili riusciti» è la percentuale reale nella stessa fascia. Sotto i 30 casi non si mostra.
- «Classifica» mostra le classifiche di Setka Cup e Liga Pro calcolate dalla VM (`classifica.json`, letto solo aprendo quella sezione) e quella mondiale ITTF. La posizione è accanto a ogni nome; toccandola nella scheda si apre la pagina del giocatore.
- «Invia a BankBet» segna la bolletta nel registro e apre BankBet con la scommessa già compilata, da controllare e salvare là. Serve la puntata. C'è anche in «Rendimento», accanto alle giocate con soldi. Non vale per la Liga Pro. L'esito in BankBet lo segna la VM ogni ora (`bankbet.py` nel repository `pingpong`). Togliere una giocata qui non la toglie da BankBet.
- «Le tue giocate», in fondo alla scheda della partita, conta quante volte hai giocato ognuno dei due atleti vincente o perdente (scegliendo il suo avversario) e le elenca con l'esito. Vale il risultato della singola partita, non della bolletta; una partita giocata da sola e in bolletta conta una volta.
- «Rendimento» si apre con «1 € su ogni segnale»: quanto si guadagna o si perde puntando la stessa cifra su tutti i consigli usciti, separati per campionato. È la resa pubblicata dalla VM per il numero di segnali.
- Sul telefono, sotto ogni partita ci sono i numeri principali e «Statistiche», che apre la stessa scheda del PC. Da lì si passa alla partita vicina con le frecce e la bolletta resta in vista in basso.
- Nel registro la puntata in euro è facoltativa. Senza rete la giocata resta sul dispositivo e parte appena torna. Il risultato arriva da solo se apri l'app entro 14 giorni.

## Primo avvio

1. Crea un [token GitHub](https://github.com/settings/personal-access-tokens/new) limitato a `pingpong_dati`, con «Contents: Read and write».
2. Apri l'app, incolla il token e premi «Salva e collega».

## Grafica

Stile «Due gomme»: rosso chi si gioca, nero l'avversario, come le due gomme di una racchetta. I disegni sono in `js/disegni.js` e prendono i colori da `css/app.css`, anche nel tema scuro.

## Sviluppo

Nessuna compilazione. Test: `npm test`. In locale: `python -m http.server`. Quando cambia l'elenco dei file, aggiorna `FILE` e la versione in `sw.js`.

Font: Archivo, licenza SIL Open Font (`fonts/LICENSE`).
