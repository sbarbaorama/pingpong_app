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
