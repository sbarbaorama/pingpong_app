// consigli.json (scritto dalla VM) e registro.json (scritto dall'app) nel repository privato, con l'API di GitHub.
// Il token resta in questo browser.
const BASE = "https://api.github.com/repos/sbarbaorama/pingpong_dati/contents/";
let copie = new Map();      // file -> { etag, dati }

const testa = (token, accept) => ({ Authorization: `Bearer ${token}`, Accept: accept });
const errore = (status, scrittura = false) => Object.assign(new Error(`GitHub ${status}`), { status, scrittura });

async function scarica(file, token, accept, estrai, fetchImpl) {
  const nota = copie.get(file), headers = testa(token, accept);
  if (nota?.etag) headers["If-None-Match"] = nota.etag;
  const r = await fetchImpl(BASE + file, { headers, cache: "no-store", signal: AbortSignal.timeout(30000) });
  if (r.status === 304 && nota) return nota.dati;
  if (!r.ok) throw errore(r.status);
  const dati = estrai(await r.json());
  copie.set(file, { etag: r.headers.get("ETag"), dati });
  return dati;
}

export const leggi = (token, f = fetch) => scarica("consigli.json", token, "application/vnd.github.raw+json", (d) => d, f);
export const leggiClassifica = (token, f = fetch) => scarica("classifica.json", token, "application/vnd.github.raw+json", (d) => d, f);

const daBase64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
const inBase64 = (t) => btoa(Array.from(new TextEncoder().encode(t), (b) => String.fromCharCode(b)).join(""));

// Legge il registro, lo unisce con quello locale e lo riscrive solo se è cambiato. Se intanto ha scritto un altro
// dispositivo o la VM, rilegge e riprova. Torna il registro unito.
export async function sincronizza(token, unisci, f = fetch) {
  for (let t = 1; ; t++) {
    let remoto = { giocate: [], sha: null };
    try {
      remoto = await scarica("registro.json", token, "application/vnd.github+json", (d) => ({ giocate: JSON.parse(daBase64(d.content)).giocate, sha: d.sha }), f);
    } catch (e) { if (e.status !== 404) throw e; }
    const unito = unisci(remoto.giocate);
    if (JSON.stringify(unito) === JSON.stringify(remoto.giocate)) return unito;
    const corpo = { message: "registro", content: inBase64(JSON.stringify({ v: 1, giocate: unito }, null, 1)) };
    if (remoto.sha) corpo.sha = remoto.sha;
    const r = await f(BASE + "registro.json", { method: "PUT", headers: testa(token, "application/vnd.github+json"), body: JSON.stringify(corpo), signal: AbortSignal.timeout(30000) });
    copie.delete("registro.json");
    if (r.ok) return unito;
    if (!(r.status === 409 || r.status === 422) || t === 4) throw errore(r.status, true);
  }
}

export function dimentica() { copie = new Map(); }

export function spiega(e) {
  if (e?.scrittura && (e.status === 403 || e.status === 404)) return "Il token può solo leggere: le scommesse restano su questo dispositivo. Su GitHub cambia «Contents» in «Read and write».";
  if (e?.status === 401) return "Il token non è valido o è scaduto. Creane uno nuovo e inseriscilo in Impostazioni.";
  if (e?.status === 403 || e?.status === 429) return "GitHub ha rifiutato la richiesta. Controlla i permessi del token oppure riprova tra qualche minuto.";
  if (e?.status === 404) return "Non trovo i consigli. La VM non li ha ancora pubblicati, oppure il token non può leggere pingpong_dati.";
  if (e?.status) return "GitHub non risponde. L'app riprova da sola.";
  if (e instanceof SyntaxError) return "I dati ricevuti non sono leggibili. L'app riprova da sola.";
  return "Nessuna connessione. L'app riprova da sola.";
}
