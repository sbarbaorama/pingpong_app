// Lettura di consigli.json dal repository privato, con l'API di GitHub. Il token resta in questo browser.
const URL_DATI = "https://api.github.com/repos/sbarbaorama/pingpong_dati/contents/consigli.json";
let etag = null, ultimo = null;

export async function leggi(token, fetchImpl = fetch) {
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github.raw+json" };
  if (etag && ultimo) headers["If-None-Match"] = etag;
  const r = await fetchImpl(URL_DATI, { headers, cache: "no-store", signal: AbortSignal.timeout(30000) });
  if (r.status === 304) return ultimo;
  if (!r.ok) throw Object.assign(new Error(), { status: r.status });
  ultimo = await r.json();
  etag = r.headers.get("ETag");
  return ultimo;
}

export function dimentica() { etag = ultimo = null; }

export function spiega(e) {
  if (e?.status === 401) return "Il token non è valido o è scaduto. Creane uno nuovo e inseriscilo in Impostazioni.";
  if (e?.status === 403 || e?.status === 429) return "GitHub ha rifiutato la richiesta. Controlla i permessi del token oppure riprova tra qualche minuto.";
  if (e?.status === 404) return "Non trovo i consigli. La VM non li ha ancora pubblicati, oppure il token non può leggere pingpong_dati.";
  if (e?.status) return "GitHub non risponde. L'app riprova da sola.";
  if (e instanceof SyntaxError) return "I dati ricevuti non sono leggibili. L'app riprova da sola.";
  return "Nessuna connessione. L'app riprova da sola.";
}
