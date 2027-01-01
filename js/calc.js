// Conti dell'app, senza schermate: si provano con node --test.
export const VECCHIE = 50 * 60;      // oltre, le quote non sono più affidabili e i consigli si nascondono
export const POCHI = 30;             // sotto, la percentuale reale non si mostra

export const SETKA = "setka_cup", LIGA = "liga_pro";

// I dati di un solo campionato. La Setka Cup è in cima al documento, la Liga Pro ha la sua sezione; null se la VM non la pubblica ancora.
export const campionato = (doc, lega) => (lega === SETKA || !doc ? doc : doc[lega] ? { ...doc, bollette: [], ...doc[lega] } : null);
export const legaDi = (giocata) => giocata.lega ?? SETKA;      // le prime giocate erano tutte di Setka Cup

export const perc = (x) => `${Math.round(x * 100)}%`;
export const segno = (x) => `${x < 0 ? "−" : "+"}${Math.abs(x * 100).toFixed(1).replace(".", ",")}%`;
export const quota = (x) => x.toFixed(2).replace(".", ",");
export const migliaia = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const euro = (x) => `${x < 0 ? "−" : ""}${Math.abs(x).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, ".")} €`;
// Guadagno puntando 1 € su ogni giocata. La VM pubblica la resa arrotondata: sopra le 100 giocate i centesimi non sono affidabili.
export const guadagno = (m) => {
  const v = m.roi * m.n, t = m.n < 100 ? euro(v) : `${v < 0 ? "−" : ""}${migliaia(Math.round(Math.abs(v)))} €`;
  return v > 0 ? `+${t}` : t;
};
export const leggiEuro = (t) => { const v = Number(String(t).trim().replace(",", ".")); return v > 0 && v < 100000 ? Math.round(v * 100) / 100 : null; };
export const leggiQuota = (t) => { const v = Number(String(t).trim().replace(",", ".")); return v > 1 && v < 1000 ? v : null; };

// Consigli ancora giocabili: quote fresche e partita non iniziata.
export function giocabili(doc, ora) {
  if (!doc || ora - doc.quote_ts > VECCHIE) return [];
  return doc.consigli.filter((c) => c.inizio > ora);
}

// Fasce di probabilità con i consigli passati e quelli nuovi insieme.
export function fasce(doc) {
  const m = new Map();
  for (const f of [...(doc.storico.fasce ?? []), ...(doc.nuovo.fasce ?? [])]) {
    const x = m.get(f.da) ?? { da: f.da, a: f.a, n: 0, previsti: 0, riusciti: 0 };
    x.n += f.n; x.previsti += f.previsto * f.n; x.riusciti += f.riusciti * f.n;
    m.set(f.da, x);
  }
  return [...m.values()].sort((x, y) => x.da - y.da)
    .map((x) => ({ da: x.da, a: x.a, n: x.n, previsto: x.previsti / x.n, riusciti: x.riusciti / x.n }));
}

export const finora = (ff, p) => ff.find((f) => p >= f.da && (p < f.a || f.a === 1) && f.n >= POCHI) ?? null;

export function totale(ff) {
  const n = ff.reduce((s, f) => s + f.n, 0);
  if (!n) return null;
  return { n, previsto: ff.reduce((s, f) => s + f.previsto * f.n, 0) / n, riusciti: ff.reduce((s, f) => s + f.riusciti * f.n, 0) / n };
}

// La regola è confermata solo da almeno 1.000 partite nuove e con un rendimento sopra lo zero anche nel caso peggiore.
export const confermata = (doc) => doc.nuovo.partite >= 1000 && doc.nuovo.roi_min > 0;

// Prima chi è in forma, poi il più probabile: lo stesso ordine con cui consigli.py verifica le bollette.
export const solidi = (lista) => [...lista].sort((a, b) => b.in_forma - a.in_forma || b.p - a.p);
export const bolletta = (gambe) => ({ p: gambe.reduce((x, g) => x * g.p, 1), quota: Math.round(gambe.reduce((x, g) => x * g.quota, 1) * 100) / 100 });
export const riposato = (c) => c.forma.oggi < c.forma_contro.oggi;

// Cerca nei nomi senza badare a maiuscole e accenti.
const piano = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function corrisponde(nome, testo) {
  const n = piano(nome);
  return piano(testo).split(/\s+/).every((p) => n.includes(p));
}

// Una bolletta è persa appena perde una partita, vinta solo quando le ha vinte tutte.
export const esitoBolletta = (gambe) => (gambe.some((x) => x.vinta === false) ? false : gambe.every((x) => x.vinta) ? true : null);

// Chiude le giocate segnate di cui è arrivato il risultato.
export function chiudi(registro, esiti) {
  const esito = (x) => (x.vinta == null && esiti?.[x.id] ? { ...x, vinta: esiti[x.id] === x.lato } : x);
  return registro.map((g) => {
    if (!g.gambe) return esito(g);
    const gambe = g.gambe.map(esito);
    return { ...g, gambe, vinta: g.vinta ?? esitoBolletta(gambe) };
  });
}

const chiaveGiocata = (g) => `${g.id}-${g.lato}`;

// Unisce i registri di due dispositivi: per ogni giocata vale la modifica più recente e un esito noto non si perde.
// Le giocate tolte restano segnate come tali per 30 giorni, altrimenti un altro dispositivo le rimetterebbe.
export function unisci(a, b, ora) {
  const m = new Map();
  for (const g of [...a, ...b]) {
    const k = chiaveGiocata(g), x = m.get(k);
    const nuova = !x || (g.mod ?? 0) > (x.mod ?? 0) ? g : x;
    const u = { ...nuova, vinta: nuova.vinta ?? x?.vinta ?? g.vinta ?? null };
    if (u.gambe) u.gambe = u.gambe.map((l, i) => ({ ...l, vinta: l.vinta ?? x?.gambe?.[i]?.vinta ?? g.gambe?.[i]?.vinta ?? null }));
    m.set(k, u);
  }
  return [...m.values()].filter((g) => !g.tolta || g.inizio > ora - 30 * 86400)
    .sort((x, y) => x.inizio - y.inizio || (chiaveGiocata(x) < chiaveGiocata(y) ? -1 : 1));
}

export function bilancio(tutte) {
  const registro = tutte.filter((g) => !g.tolta), soldi = registro.filter((g) => g.vinta != null && g.puntata);
  const c = registro.filter((g) => g.vinta != null);
  const utile = c.reduce((s, g) => s + (g.vinta ? g.quota - 1 : -1), 0);
  return { segnate: registro.length, chiuse: c.length, vinte: c.filter((g) => g.vinta).length, utile, roi: c.length ? utile / c.length : null,
    puntati: soldi.reduce((s, g) => s + g.puntata, 0), guadagno: soldi.reduce((s, g) => s + g.puntata * (g.vinta ? g.quota - 1 : -1), 0) };
}

// Indirizzo della «nuova scommessa» di BankBet già compilata, nel formato di bankbet/js/signals.js.
// Nelle multiple BankBet ricalcola la quota da quelle delle partite: se quella giocata è diversa lo dice la nota.
export function linkBankbet(g) {
  const gambe = g.gambe ?? [g], uno = gambe.length === 1 ? gambe[0] : null, partita = (l) => (l.contro ? `${l.gioca} - ${l.contro}` : l.gioca);
  const note = [!uno && bolletta(gambe).quota !== g.quota ? `Quota totale giocata ${quota(g.quota)}: correggi le quote delle partite` : "",
    g.vinta == null ? "" : `Già conclusa: ${g.vinta ? "vinta" : "persa"}`].filter(Boolean).join(". ");
  const q = { src: "pingpong", sport: "Ping pong", comp: "Setka Cup", ev: uno ? partita(uno) : `Ping pong: ${g.gioca}`, mkt: uno ? "Vincente" : "", sel: uno ? uno.gioca : "",
    odds: g.quota.toFixed(2), stake: g.puntata ? g.puntata.toFixed(2) : "", prob: (g.p * 100).toFixed(1), ref: uno ? `pp:${uno.id}` : "",
    date: new Date(gambe[0].inizio * 1000).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }), tags: uno ? "singola app" : "multipla app", note,
    legs: uno ? "" : JSON.stringify(gambe.map((l) => ({ e: partita(l), m: "Vincente", s: l.gioca, o: l.quota, r: `pp:${l.id}` }))) };
  return `https://sbarbaorama.github.io/bankbet/#new?${Object.entries(q).filter(([, v]) => v !== "").map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}

// Le partite in cui ho giocato un atleta, su di lui o sul suo avversario. Una partita giocata da sola e in bolletta conta una volta.
export function mieGiocate(registro, nomi, lega) {
  const m = new Map();
  for (const g of registro) {
    if (g.tolta || legaDi(g) !== lega) continue;
    for (const l of g.gambe ?? [g]) {
      const k = `${l.id}-${l.lato}`;
      if ((nomi.includes(l.gioca) || nomi.includes(l.contro)) && m.get(k)?.vinta == null) m.set(k, l);
    }
  }
  return [...m.values()].sort((a, b) => b.inizio - a.inizio);
}
export const conta = (gg) => ({ n: gg.length, vinte: gg.filter((g) => g.vinta).length, perse: gg.filter((g) => g.vinta === false).length });
