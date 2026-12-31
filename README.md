# Ping pong

App dei consigli sulle partite di Setka Cup: chi giocare, percentuale di successo prevista, quota minima da accettare e quanto sono riusciti davvero i consigli simili.

Indirizzo: https://sbarbaorama.github.io/pingpong_app/

**La regola è in prova.** Sui dati passati i consigli hanno reso il -4,5%. L'avviso resta in cima all'app finché non ci sono almeno 1.000 partite valutate con quote registrate prima dell'inizio e un rendimento sopra lo zero anche nel caso peggiore dell'intervallo al 90%.

## Come funziona

La VM calcola i consigli (`consigli.py` nel repository `pingpong`) e li scrive in `consigli.json` nel repository privato `pingpong_dati`. L'app è una pagina statica che lo legge ogni 2 minuti con un token GitHub in sola lettura. Token e registro delle giocate restano nel browser: qui c'è solo il codice.

- I consigli spariscono se le quote hanno più di 40 minuti e quando la partita inizia.
- «Finora» è la percentuale reale dei consigli passati nella stessa fascia. Sotto i 30 casi non si mostra.
- Il registro di prova segue le giocate che segni, su quel dispositivo. Il risultato arriva da solo se apri l'app entro 14 giorni.

## Primo avvio

1. Crea un [token GitHub](https://github.com/settings/personal-access-tokens/new) limitato a `pingpong_dati`, con «Contents: Read-only».
2. Apri l'app, incolla il token e premi «Salva e collega».

## Sviluppo

Nessuna compilazione. Test: `npm test`. In locale: `python -m http.server`. Quando cambia l'elenco dei file, aggiorna `FILE` e la versione in `sw.js`.

Font: IBM Plex, licenza SIL Open Font (`fonts/LICENSE`).
