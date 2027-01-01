import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../js/calc.js";
import { leggi, sincronizza, dimentica, spiega } from "../js/repo.js";

const doc = {
  quote_ts: 1000, consigli: [{ id: "1", inizio: 900 }, { id: "2", inizio: 2000 }],
  storico: { fasce: [{ da: 0.5, a: 0.6, n: 90, previsto: 0.55, riusciti: 0.5 }, { da: 0.8, a: 1, n: 10, previsto: 0.83, riusciti: 0.7 }] },
  nuovo: { partite: 5, fasce: [{ da: 0.5, a: 0.6, n: 10, previsto: 0.55, riusciti: 1 }] },
};

test("restano solo le partite non iniziate e con quote fresche", () => {
  assert.deepEqual(C.giocabili(doc, 1100).map((c) => c.id), ["2"]);
  assert.deepEqual(C.giocabili(doc, 1000 + C.VECCHIE), []);
  assert.equal(C.giocabili({ ...doc, consigli: [{ inizio: 9999 }] }, 1000 + C.VECCHIE + 1).length, 0);
});

test("la percentuale reale unisce passato e nuovo e tace con pochi casi", () => {
  const ff = C.fasce(doc);
  assert.equal(ff[0].n, 100);
  assert.ok(Math.abs(C.finora(ff, 0.55).riusciti - 0.55) < 1e-9);
  assert.equal(C.finora(ff, 0.9), null);
  assert.equal(C.finora(ff, 0.6), null);
  assert.equal(C.totale(ff).n, 110);
  assert.equal(C.totale([]), null);
});

test("quote e numeri in italiano", () => {
  assert.equal(C.leggiQuota("1,91"), 1.91);
  assert.equal(C.leggiQuota("1"), null);
  assert.equal(C.leggiQuota("abc"), null);
  assert.equal(C.segno(-0.045), "−4,5%");
  assert.equal(C.migliaia(1234567), "1.234.567");
});

test("il registro si chiude dal lato giusto e il bilancio conta solo le chiuse", () => {
  const r = C.chiudi([{ id: "1", lato: "c", quota: 2.5 }, { id: "2", lato: "c", quota: 2 }, { id: "3", lato: "t", quota: 2 }], { 1: "c", 2: "t" });
  assert.deepEqual(r.map((g) => g.vinta), [true, false, undefined]);
  const b = C.bilancio(r);
  assert.deepEqual([b.segnate, b.chiuse, b.vinte, b.utile, b.roi], [3, 2, 1, 0.5, 0.25]);
});

test("confermata solo con 1.000 partite e minimo sopra zero", () => {
  assert.equal(C.confermata({ nuovo: { partite: 1500, roi_min: -0.01 } }), false);
  assert.equal(C.confermata({ nuovo: { partite: 999, roi_min: 0.1 } }), false);
  assert.equal(C.confermata({ nuovo: { partite: 1000, roi_min: 0.01 } }), true);
});

test("la lettura riusa la copia se non è cambiato niente e spiega gli errori", async () => {
  dimentica();
  const ok = async () => ({ ok: true, status: 200, json: async () => ({ v: 1 }), headers: new Headers({ ETag: '"a"' }) });
  const d = await leggi("t", ok);
  let inviato;
  assert.equal(await leggi("t", async (_, o) => { inviato = o.headers; return { status: 304 }; }), d);
  assert.equal(inviato["If-None-Match"], '"a"');
  await assert.rejects(leggi("t", async () => ({ ok: false, status: 401 })), (e) => /scaduto/.test(spiega(e)));
});

test("due dispositivi: vince la modifica più recente e l'esito non si perde", () => {
  const g = (id, mod, x) => ({ id, lato: "c", inizio: 1000, mod, vinta: null, ...x });
  const u = C.unisci([g("1", 1, { vinta: true }), g("2", 5)], [g("1", 2, { quota: 3 }), g("2", 6, { tolta: true }), g("3", 1)], 2000);
  assert.deepEqual(u.map((x) => [x.id, x.vinta, Boolean(x.tolta)]), [["1", true, false], ["2", null, true], ["3", null, false]]);
  assert.equal(u[0].quota, 3);
  assert.deepEqual(C.unisci(u, u, 2000), u);
  assert.equal(C.unisci(u, [], 1000 + 31 * 86400).length, 2);
});

test("bilancio in euro, senza le giocate tolte", () => {
  const b = C.bilancio([{ quota: 2.5, puntata: 10, vinta: true }, { quota: 2, puntata: 5, vinta: false }, { quota: 2, vinta: true }, { quota: 9, puntata: 99, vinta: true, tolta: true }]);
  assert.deepEqual([b.segnate, b.puntati, b.guadagno], [3, 15, 10]);
  assert.equal(C.euro(-1234.5), "−1.234,50 €");
  assert.equal(C.leggiEuro("0"), null);
});

test("il registro si riscrive solo se cambia e riprova sul conflitto", async () => {
  dimentica();
  const file = (x) => Buffer.from(JSON.stringify({ v: 1, giocate: x })).toString("base64");
  let salvato = [{ id: "è" }], sha = 1, scritture = 0, conflitto = true;
  const f = async (_, o) => {
    if (o.method !== "PUT") return { ok: true, status: 200, headers: new Headers(), json: async () => ({ content: file(salvato), sha: String(sha) }) };
    scritture++;
    if (conflitto) { conflitto = false; salvato = [{ id: "è" }, { id: "altro" }]; sha++; return { ok: false, status: 409 }; }
    const b = JSON.parse(o.body); assert.equal(b.sha, String(sha));
    salvato = JSON.parse(Buffer.from(b.content, "base64")).giocate; return { ok: true, status: 200 };
  };
  await sincronizza("t", (r) => [...r, { id: "mio" }], f);
  assert.deepEqual(salvato.map((x) => x.id), ["è", "altro", "mio"]);
  await sincronizza("t", (r) => r, f);
  assert.equal(scritture, 2);
  await assert.rejects(sincronizza("t", () => [{ id: "x" }], async (u, o) => (o.method === "PUT" ? { ok: false, status: 403 } : f(u, o))), (e) => /solo leggere/.test(spiega(e)));
});

test("bolletta: prima chi è in forma, poi il più probabile", () => {
  const l = [{ id: "1", p: 0.8, quota: 1.2, in_forma: false }, { id: "2", p: 0.7, quota: 1.4, in_forma: true }, { id: "3", p: 0.75, quota: 1.3, in_forma: false }];
  assert.deepEqual(C.solidi(l).map((x) => x.id), ["2", "1", "3"]);
  const b = C.bolletta(C.solidi(l).slice(0, 2));
  assert.ok(Math.abs(b.p - 0.56) < 1e-9);
  assert.equal(b.quota, 1.68);
});

test("bolletta: basta una persa, servono tutte vinte, e gli esiti parziali non si perdono", () => {
  const b = { id: "x", lato: "b", inizio: 1000, mod: 1, quota: 1.8, vinta: null, gambe: [{ id: "1", lato: "c", vinta: null }, { id: "2", lato: "t", vinta: null }] };
  const meta = C.chiudi([b], { 1: "c" });
  assert.deepEqual([meta[0].vinta, meta[0].gambe[0].vinta], [null, true]);
  assert.equal(C.chiudi(meta, { 2: "t" })[0].vinta, true);
  assert.equal(C.chiudi([b], { 2: "c" })[0].vinta, false);
  assert.equal(C.unisci([b], meta, 2000)[0].gambe[0].vinta, true);
});

test("la ricerca nella classifica ignora maiuscole, accenti e ordine", () => {
  assert.ok(C.corrisponde("HORÁK Jan", "jan horak"));
  assert.ok(C.corrisponde("Yan Krol", ""));
  assert.ok(!C.corrisponde("Yan Krol", "krolenko"));
});

test("i due campionati restano separati", () => {
  const due = { ...doc, bollette: [1], valutate: 9, liga_pro: { valutate: 3, consigli: [{ id: "7", inizio: 2000 }], storico: {}, nuovo: { partite: 0 } } };
  assert.equal(C.campionato(due, C.SETKA), due);
  const l = C.campionato(due, C.LIGA);
  assert.deepEqual([l.valutate, l.quote_ts, l.bollette, C.giocabili(l, 1100).map((c) => c.id)], [3, 1000, [], ["7"]]);
  assert.equal(C.campionato(doc, C.LIGA), null);
  assert.deepEqual(C.giocabili(C.campionato(doc, C.LIGA), 1100), []);
  assert.deepEqual([{}, { lega: C.LIGA }].map(C.legaDi), [C.SETKA, C.LIGA]);
});

test("BankBet riceve singole e multiple già compilate", () => {
  const l = (id, gioca, contro, quota) => ({ id, lato: "c", inizio: 1798758000, gioca, contro, p: 0.7, quota, vinta: null });     // 01/01/2027, 00:00 a Roma
  const leggi = (g) => Object.fromEntries(new URLSearchParams(C.linkBankbet(g).split("#new?")[1]));
  const uno = leggi({ gioca: "Krol", p: 0.7, quota: 1.35, puntata: 5, vinta: null, gambe: [l("9", "Yan Krol", "Ivan Bó & C", 1.33)] });
  assert.deepEqual([uno.ev, uno.sel, uno.odds, uno.stake, uno.prob, uno.date, uno.ref, uno.legs, uno.note], ["Yan Krol - Ivan Bó & C", "Yan Krol", "1.35", "5.00", "70.0", "2027-01-01", "pp:9", undefined, undefined]);
  const due = { gioca: "Krol + Rossi", p: 0.49, quota: 1.68, puntata: 2.5, vinta: null, gambe: [l("9", "Yan Krol", "A", 1.2), l("8", "Ugo Rossi", "B", 1.4)] };
  assert.deepEqual(JSON.parse(leggi(due).legs)[1], { e: "Ugo Rossi - B", m: "Vincente", s: "Ugo Rossi", o: 1.4, r: "pp:8" });
  assert.deepEqual([leggi(due).note, leggi(due).stake], [undefined, "2.50"]);
  assert.match(leggi({ ...due, quota: 1.7, vinta: true }).note, /1,70.*vinta/);
});

test("guadagno puntando 1 € su ogni segnale", () => {
  assert.deepEqual([{ n: 20, roi: 0.0828 }, { n: 2, roi: -0.1665 }, { n: 3361, roi: -0.0366 }, { n: 40000, roi: 0.05 }].map(C.guadagno), ["+1,66 €", "−0,33 €", "−123 €", "+2.000 €"]);
});

test("sul telefono il menu non sparisce con la testata", async () => {
  const { readFileSync } = await import("node:fs"), leggiFile = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  assert.match(leggiFile("index.html"), /<header class="testa">.*<nav id="nav"/);
  assert.doesNotMatch(leggiFile("css/app.css"), /(^|[},{])\s*(\.testa|header|nav|#nav)\s*\{[^}]*display:\s*none/m);
});

test("le giocate sui due atleti contano ogni partita una volta, con il suo esito", () => {
  const l = (id, gioca, contro, vinta, inizio) => ({ id, lato: "c", gioca, contro, vinta, inizio });
  const registro = [
    { ...l("1", "Anna", "Zoe", true, 10) },                                                            // vecchio formato, senza gambe
    { id: "2-c", lato: "b", lega: C.SETKA, vinta: null, gambe: [l("2", "Zoe", "Bea", null, 30)] },
    { id: "2-c_3-c", lato: "b", lega: C.SETKA, vinta: false, gambe: [l("2", "Zoe", "Bea", true, 30), l("3", "Ida", "Zoe", false, 30)] },
    { id: "4-c", lato: "b", lega: C.SETKA, tolta: true, vinta: true, gambe: [l("4", "Anna", "Zoe", true, 40)] },
    { id: "5-c", lato: "b", lega: C.LIGA, vinta: true, gambe: [l("5", "Anna", "Zoe", true, 50)] },
  ];
  const gg = C.mieGiocate(registro, ["Anna", "Bea"], C.SETKA);
  assert.deepEqual(gg.map((g) => [g.id, g.vinta]), [["2", true], ["1", true]]);
  assert.deepEqual(C.mieGiocate([...registro].reverse(), ["Anna", "Bea"], C.SETKA).map((g) => g.vinta), [true, true]);
  assert.deepEqual(C.mieGiocate(registro, ["Nessuno"], C.SETKA), []);
  assert.deepEqual(C.conta([{ vinta: true }, { vinta: false }, { vinta: null }]), { n: 3, vinte: 1, perse: 1 });
});
