import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../js/calc.js";
import { leggi, dimentica, spiega } from "../js/repo.js";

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
