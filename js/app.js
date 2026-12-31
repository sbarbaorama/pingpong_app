import * as C from "./calc.js";
import { leggi, sincronizza, dimentica, spiega } from "./repo.js";

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const memoria = {
  get: (k, alt) => { try { return JSON.parse(localStorage.getItem(`pingpong-${k}`)) ?? alt; } catch { return alt; } },
  set: (k, v) => { try { localStorage.setItem(`pingpong-${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
const s = { doc: memoria.get("dati", null), errore: null, erroreRegistro: null, puntata: memoria.get("puntata", null), ordine: memoria.get("ordine", "ora"), scelto: null, quote: {}, registro: memoria.get("registro", []) };
const larga = matchMedia("(min-width:1000px)");
const adesso = () => Math.floor(Date.now() / 1000);
const token = () => memoria.get("token", "");

const fmt = (opz) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", ...opz });
const fOra = fmt({ hour: "2-digit", minute: "2-digit" }), fGiorno = fmt({ day: "2-digit", month: "2-digit" });
const ore = (t) => fOra.format(t * 1000), giorno = (t) => fGiorno.format(t * 1000);
const quando = (t) => (giorno(t) === giorno(adesso()) ? ore(t) : `${giorno(t)} ${ore(t)}`);
const cognome = (n) => { const p = n.split(" "); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(" ")}` : n; };

// Nella lista basta il cognome, tranne tra omonimi.
const breve = (n, altro) => { const c = n.split(" ").slice(1).join(" "); return !c || altro.endsWith(` ${c}`) ? cognome(n) : c; };

const segnata = (c) => s.registro.find((g) => !g.tolta && g.id === c.id && g.lato === c.lato);

function avvisoProva() {
  if (C.confermata(s.doc)) return "";
  const t = C.totale(C.fasce(s.doc));
  const testo = t ? `Finora è riuscito il ${C.perc(t.riusciti)} dei consigli, contro il ${C.perc(t.previsto)} previsto.` : "Non ci sono ancora risultati.";
  return `<p class="avviso"><strong>In prova.</strong> ${testo} Osserva, non puntare.</p>`;
}

function statoVecchio() {
  const min = Math.round((adesso() - s.doc.quote_ts) / 60);
  return `<div class="avviso"><strong>Consigli sospesi.</strong> Le ultime quote sono di ${min < 120 ? `${min} minuti` : `${Math.round(min / 60)} ore`} fa e potrebbero essere cambiate. Tornano da soli quando la VM ricomincia a raccogliere.</div>`;
}

function vistaOggi() {
  const lista = C.giocabili(s.doc, adesso()), ff = C.fasce(s.doc), n = lista.length;
  const ordinati = s.ordine === "prob" ? [...lista].sort((a, b) => b.p - a.p) : lista;
  const titolo = `<h1>${n ? `${n} ${n === 1 ? "consiglio" : "consigli"} in Setka Cup` : "Nessun consiglio ora"}</h1>`;
  if (!n) {
    const vecchio = adesso() - s.doc.quote_ts > C.VECCHIE;
    return `<div class="pila">${titolo}${vecchio ? statoVecchio() : `<p>Ho valutato ${s.doc.valutate} partite e nessuna ha una quota abbastanza alta. Le quote si aggiornano ogni 20 minuti.</p>`}</div>`;
  }
  const scelto = ordinati.find((c) => chiave(c) === s.scelto) ?? ordinati[0];
  const righe = ordinati.map((c) => {
    const f = C.finora(ff, c.p), k = chiave(c), segn = segnata(c);
    return `<tr data-riga="${esc(k)}"${larga.matches ? ` aria-selected="${c === scelto}"` : ""}><td class="o">${ore(c.inizio)}${giorno(c.inizio) === giorno(adesso()) ? "" : `<br>${giorno(c.inizio)}`}</td>
<th scope="row" class="g"><a href="#partita/${encodeURIComponent(k)}" data-apri="${esc(k)}"><b>${esc(c.gioca)}</b><span class="stretto">contro ${esc(breve(c.contro, c.gioca))}, quota <b>${C.quota(c.quota)}</b></span>${segn ? '<span class="segnata">Segnata</span>' : ""}</a></th>
<td class="p"><span class="perc">${C.perc(c.p)}</span><span class="fin">${f ? `finora ${C.perc(f.riusciti)}` : "pochi dati"}</span></td>
<td class="largo nome">${esc(c.contro)}</td><td class="largo">${C.quota(c.quota)}</td><td class="largo">${C.quota(c.minima)}</td></tr>`;
  }).join("");
  const bottone = (id, t) => `<button data-ordine="${id}" aria-pressed="${s.ordine === id}">${t}</button>`;
  return `<div class="pila">${titolo}${avvisoProva()}<div class="ordina" role="group" aria-label="Ordina">${bottone("ora", "Per orario")}${bottone("prob", "Più probabili")}</div>
<div class="due"><div class="pila stretta"><table class="lista"><thead><tr><th scope="col" class="o">Ore</th><th scope="col" class="g">Gioca</th><th scope="col" class="p">Previsto</th><th scope="col" class="largo nome">Contro</th><th scope="col" class="largo">Quota</th><th scope="col" class="largo">Minima</th></tr></thead><tbody>${righe}</tbody></table>
<p class="piccolo muto">«Finora» è quanto sono riusciti davvero i consigli passati con una percentuale simile.</p></div>
<aside>${larga.matches ? scheda(scelto, ff) : ""}</aside></div></div>`;
}

const chiave = (c) => `${c.id}-${c.lato}`;

function scheda(c, ff) {
  const f = C.finora(ff, c.p), serve = 1 / c.quota, k = chiave(c), q = s.quote[k] ?? c.quota, b = c.scontri;
  const riga = (t, x, y) => `<tr><th scope="row">${t}</th><td>${x}</td><td>${y}</td></tr>`;
  const vinte = (x) => (x.giocate ? `${x.vinte} / ${x.giocate}` : "0");
  const ultimi = b.ultimi.map(([t, io, lui]) => `<tr><th scope="row">${giorno(t)}</th><td>${io}-${lui}</td><td>${esc(cognome(io > lui ? c.gioca : c.contro))}</td></tr>`).join("");
  return `<div class="pila"><p class="muto">Setka Cup, ore ${quando(c.inizio)}, contro ${esc(c.contro)}</p>
<section class="carta pila"><div class="eroe"><div><div class="muto">Gioca</div><h1>${esc(c.gioca)}</h1></div><span class="perc">${C.perc(c.p)}</span></div>
<div class="barra" role="img" aria-label="Previsto ${C.perc(c.p)}, serve ${C.perc(serve)}"><i style="width:${c.p * 100}%"></i><u style="left:${serve * 100}%"></u></div>
<p>Per andare in pari alla quota ${C.quota(c.quota)} serve il ${C.perc(serve)}, la tacca nera. ${f ? `Finora i consigli fra ${C.perc(f.da)} e ${C.perc(f.a)} sono riusciti nel <strong>${C.perc(f.riusciti)}</strong> dei casi.` : "Non ci sono abbastanza consigli passati simili per un confronto."}</p></section>
<section class="carta pila"><h2><label for="q">Che quota vedi tu?</label></h2><div class="quota"><button data-passo="-0.05" aria-label="Abbassa la quota">−</button><input id="q" inputmode="decimal" autocomplete="off" value="${C.quota(q)}" data-quota="${esc(k)}"><button data-passo="0.05" aria-label="Alza la quota">+</button></div>
<div id="verdetto" aria-live="polite">${verdetto(c, q)}</div>
${segnata(c) ? `<p>Segnata a quota ${C.quota(segnata(c).quota)}${segnata(c).puntata ? `, puntata ${C.euro(segnata(c).puntata)}` : ", senza soldi"}.</p>` : `<label class="campo" for="puntata">Puntata in euro (vuoto: solo prova)<input id="puntata" inputmode="decimal" autocomplete="off" value="${s.puntata ? C.quota(s.puntata) : ""}"></label>`}
<button class="primario" data-segna="${esc(k)}">${segnata(c) ? "Togli dal registro" : "Segna nel registro"}</button></section>
<table><thead><tr><th scope="col">Ultimi 30 giorni</th><th scope="col">${esc(cognome(c.gioca))}</th><th scope="col">${esc(cognome(c.contro))}</th></tr></thead><tbody>
${riga("Partite vinte", vinte(c.forma), vinte(c.forma_contro))}${riga("Ultime, dalla più recente", c.forma.ultime || "–", c.forma_contro.ultime || "–")}${riga("Scontri diretti vinti, in totale", b.vinti, b.giocati - b.vinti)}${riga("Quota bet365", C.quota(c.quota), C.quota(c.quota_contro))}</tbody></table>
${ultimi ? `<table><thead><tr><th scope="col">Ultimi scontri</th><th scope="col">Set</th><th scope="col">Vince</th></tr></thead><tbody>${ultimi}</tbody></table>` : ""}</div>`;
}

function verdetto(c, q) {
  if (q == null) return `<div class="verdetto no">Scrivi una quota maggiore di 1</div>`;
  const ok = q >= c.minima;
  return `<div class="verdetto ${ok ? "bene" : "no"}">${ok ? `Conviene secondo il modello: valore ${segnoIntero(C.valore(c.p, q))}` : `Lascia perdere: serve almeno ${C.quota(c.minima)}`}</div>`;
}
const segnoIntero = (x) => `${x < 0 ? "−" : "+"}${Math.abs(Math.round(x * 100))}%`;

function vistaPartita(k) {
  const c = C.giocabili(s.doc, adesso()).find((x) => chiave(x) === k);
  return `<div class="pila"><a class="indietro" href="#oggi">‹ Oggi</a>${c ? scheda(c, C.fasce(s.doc)) : "<p>Questo consiglio non è più valido: la partita è iniziata oppure la quota è scesa.</p>"}</div>`;
}

function vistaRendimento() {
  const d = s.doc, ff = C.fasce(d), t = C.totale(ff), st = d.storico, nu = d.nuovo, b = C.bilancio(s.registro), mie = s.registro.filter((g) => !g.tolta).sort((x, y) => y.inizio - x.inizio);
  const intervallo = (x) => (x.roi_min != null ? `Fra ${C.segno(x.roi_min)} e ${C.segno(x.roi_max)}, con un margine del 90%` : "Troppo pochi per un margine");
  const riga = (n, nota, v) => `<div class="riga"><div><strong>${n}</strong><div class="muto">${nota}</div></div><strong class="n">${v}</strong></div>`;
  const fascia = (f) => (f.da === 0 ? `Fino a ${C.perc(f.a)}` : f.a === 1 ? `Oltre ${C.perc(f.da)}` : `${Math.round(f.da * 100)}-${C.perc(f.a)}`);
  const cella = (f, n) => `<tr><th scope="row">${n}</th><td>${C.perc(f.previsto)}</td><td>${C.perc(f.riusciti)}</td><td>${C.migliaia(f.n)}</td></tr>`;
  const avanti = Math.min(nu.partite / 1000, 1) * 100;
  const rec = d.recenti.map((r) => `<tr><th scope="row">${quando(r.inizio)}<br><strong>${esc(r.gioca)}</strong></th><td>${C.perc(r.p)}</td><td>${C.quota(r.quota)}</td><td>${r.vinta ? "Vinta" : "Persa"}</td></tr>`).join("");
  return `<div class="pila"><h1>Rendimento</h1>
<section class="carta pila stretta"><h2>Verifica con quote prima della partita</h2><div><strong style="font-size:26px">${C.migliaia(nu.partite)}</strong> di circa 1.000 partite</div><div class="barra" style="height:10px"><i style="width:${avanti}%"></i></div>
${nu.consigli ? riga("Rendimento dei consigli", `${nu.consigli} consigli. ${intervallo(nu)}`, C.segno(nu.roi)) : '<p class="muto">I primi risultati arrivano poche ore dopo i primi consigli.</p>'}</section>
<section class="carta"><h2 style="margin-bottom:12px">Il tuo registro</h2>${b.chiuse ? riga(`Vinte ${b.vinte} su ${b.chiuse}`, `${b.segnate - b.chiuse} in attesa. Come se puntassi sempre la stessa cifra`, C.segno(b.roi)) + (b.puntati ? riga("Con le tue puntate", `${C.euro(b.puntati)} puntati`, `${b.guadagno > 0 ? "+" : ""}${C.euro(b.guadagno)}`) : "") : `<p class="muto">${b.segnate ? `${b.segnate} in attesa del risultato.` : "Segna un consiglio dalla sua scheda per seguirlo qui."}</p>`}${s.erroreRegistro ? `<p class="avviso" style="margin-top:12px">${esc(s.erroreRegistro)}</p>` : ""}</section>
${mie.length ? `<section class="pila stretta"><table><thead><tr><th scope="col">Le tue giocate</th><th scope="col">Quota</th><th scope="col">Puntata</th><th scope="col">Esito</th></tr></thead><tbody>${mie.slice(0, 50).map((g) => `<tr><th scope="row">${quando(g.inizio)}<br><strong>${esc(g.gioca)}</strong><br><button class="link" data-togli="${esc(chiave(g))}" aria-label="Togli ${esc(g.gioca)}">Togli</button></th><td>${C.quota(g.quota)}</td><td>${g.puntata ? C.euro(g.puntata) : "prova"}</td><td>${g.vinta == null ? "in attesa" : g.vinta ? "Vinta" : "Persa"}</td></tr>`).join("")}</tbody></table>${mie.length > 50 ? '<p class="piccolo muto">Qui le ultime 50. Il rendimento le conta tutte.</p>' : ""}</section>` : ""}
${t ? `<section class="pila stretta"><h2>Le percentuali si avverano?</h2><table><thead><tr><th scope="col">Previsto</th><th scope="col">Media</th><th scope="col">Riusciti</th><th scope="col">Consigli</th></tr></thead><tbody>${ff.map((f) => cella(f, fascia(f))).join("")}${cella(t, "<strong>Tutti</strong>")}</tbody></table></section>` : ""}
${st.consigli ? `<section class="carta"><h2 style="margin-bottom:12px">Dati passati, dal 25 ottobre</h2>${riga("Seguendo i consigli", `${C.migliaia(st.consigli)} consigli. ${intervallo(st)}`, C.segno(st.roi))}${riga("Giocando tutto", "Il costo medio delle quote", C.segno(st.roi_tutte))}<p class="piccolo muto" style="margin-top:12px">Queste quote sono state scaricate quasi tutte dopo le partite: contano meno di quelle nuove.</p></section>` : ""}
${rec ? `<section class="pila stretta"><h2>Ultimi consigli conclusi</h2><table><thead><tr><th scope="col">Gioca</th><th scope="col">Previsto</th><th scope="col">Quota</th><th scope="col">Esito</th></tr></thead><tbody>${rec}</tbody></table></section>` : ""}</div>`;
}

function vistaRaccolta() {
  const r = s.doc.raccolta, vecchio = adesso() - s.doc.quote_ts > C.VECCHIE, prob = r.problemi;
  const riga = (n, v) => `<tr><th scope="row">${n}</th><td>${v}</td></tr>`;
  const stato = vecchio ? statoVecchio() : prob.length ? `<div class="avviso"><strong>C'è un problema.</strong> ${prob.map(esc).join("; ")}.</div>` : `<div class="bene"><strong>Tutto regolare.</strong> Ultime quote lette alle ${quando(s.doc.quote_ts)}.</div>`;
  return `<div class="pila"><h1>Raccolta</h1>${stato}<table><thead><tr><th scope="col">Dati</th><th scope="col">${quando(s.doc.generato)}</th></tr></thead><tbody>
${riga("Partite Setka Cup con quota", C.migliaia(r.partite.setka_cup ?? 0))}${riga("Partite Liga Pro con quota", C.migliaia(r.partite.liga_pro ?? 0))}${riga("Partite Setka femminile con quota", C.migliaia(r.partite.setka_cup_women ?? 0))}${riga("Risultati salvati", C.migliaia(r.risultati))}${riga("Risultati aggiornati", r.risultati_ts ? quando(r.risultati_ts) : "mai")}${riga(`Richieste del mese, su ${C.migliaia(r.limite)}`, C.migliaia(r.richieste))}${riga("Ultimo backup", r.backup_ts ? quando(r.backup_ts) : "nessuno")}</tbody></table>
<a class="indietro" href="#impostazioni">Impostazioni</a></div>`;
}

function vistaImpostazioni() {
  const c = Boolean(token());
  return `<div class="pila"><h1>${c ? "Impostazioni" : "Collega l'app ai tuoi dati"}</h1>${s.errore ? `<p class="avviso">${esc(s.errore)}</p>` : ""}
<p>L'app legge i consigli dal repository privato pingpong_dati con un token GitHub e ci salva le tue scommesse. Il token resta solo in questo browser.</p>
<ol><li>Apri <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Nuovo token su GitHub</a>.</li><li>In «Repository access» scegli «Only select repositories» e poi solo pingpong_dati.</li><li>In «Permissions» aggiungi «Contents» e scegli «Read and write».</li><li>Crea il token, copialo e incollalo qui.</li></ol>
<label class="campo" for="token">Token<input id="token" type="password" autocomplete="off" spellcheck="false" placeholder="${c ? "Già inserito. Incolla qui per cambiarlo" : "github_pat_…"}"></label>
<button class="primario" data-salva>Salva e collega</button>${c ? '<button class="secondario" data-scollega>Scollega questo dispositivo</button>' : ""}</div>`;
}

const VOCI = { oggi: "Oggi", rendimento: "Rendimento", raccolta: "Raccolta" };

function disegna(sposta) {
  const [nome, arg] = location.hash.slice(1).split("/"), collegata = Boolean(token());
  const vista = !collegata ? "impostazioni" : ["partita", "impostazioni", ...Object.keys(VOCI)].includes(nome) ? nome : "oggi";
  $("nav").innerHTML = collegata ? Object.entries(VOCI).map(([k, t]) => `<a href="#${k}"${k === vista || (k === "oggi" && vista === "partita") || (k === "raccolta" && vista === "impostazioni") ? ' aria-current="page"' : ""}>${t}</a>`).join("") : "";
  $("nav").hidden = !collegata;
  $("ora").textContent = collegata && s.doc ? `Quote delle ${quando(s.doc.quote_ts)}` : "";
  $("vista").className = vista === "oggi" ? "larga" : "";
  let html;
  if (vista === "impostazioni") html = vistaImpostazioni();
  else if (!s.doc) html = s.errore ? `<div class="pila"><p class="avviso">${esc(s.errore)}</p><a class="indietro" href="#impostazioni">Impostazioni</a></div>` : "<p>Carico i consigli…</p>";
  else {
    html = { oggi: vistaOggi, rendimento: vistaRendimento, raccolta: vistaRaccolta, partita: () => vistaPartita(decodeURIComponent(arg ?? "")) }[vista]();
    if (s.errore) html = `<p class="avviso" style="margin-bottom:16px">${esc(s.errore)} <a href="#impostazioni">Impostazioni</a></p>${html}`;
  }
  $("vista").innerHTML = html;
  if (sposta) { scrollTo(0, 0); $("vista").focus({ preventScroll: true }); }
}

function salvaRegistro(r) { s.registro = r; memoria.set("registro", r); }

// Una alla volta: se arriva una modifica mentre si salva, si ricomincia subito dopo.
let inCorso = false, ancora = false;
async function sincronizzaRegistro() {
  if (inCorso) { ancora = true; return; }
  inCorso = true;
  const t = token();
  try {
    do {
      ancora = false;
      const unito = await sincronizza(t, (remoto) => C.unisci(remoto, s.registro, adesso()));
      if (token() !== t) return;
      salvaRegistro(C.unisci(unito, s.registro, adesso()));      // tiene le modifiche fatte durante il salvataggio
      s.erroreRegistro = null;
    } while (ancora);
  } catch (e) { s.erroreRegistro = e.scrittura ? spiega(e) : `Scommesse non ancora salvate online. ${spiega(e)}`; } finally { inCorso = false; }
}

function togli(k) {
  salvaRegistro(s.registro.map((g) => (chiave(g) === k ? { ...g, tolta: true, mod: Date.now() } : g)));
  sincronizzaRegistro().then(ridisegna);
}

// chi sta scrivendo una quota o il token non perde il campo sotto le dita
function ridisegna() { if (document.activeElement?.tagName !== "INPUT") disegna(); }

async function aggiorna() {
  const t = token();
  if (!t) return;
  try {
    const doc = await leggi(t);
    if (token() !== t) return;
    if (doc.v !== 1) throw new SyntaxError();
    s.doc = doc; s.errore = null;
    memoria.set("dati", doc);
    salvaRegistro(C.chiudi(s.registro, doc.esiti));
  } catch (e) { s.errore = spiega(e); }
  if (s.errore === null) await sincronizzaRegistro();
  ridisegna();
}

const trova = (k) => s.doc?.consigli.find((c) => chiave(c) === k);
function cambiaQuota(input, v) {
  const k = input.dataset.quota, c = trova(k);
  if (!c) return;
  if (v == null) delete s.quote[k]; else s.quote[k] = v;
  $("verdetto").innerHTML = verdetto(c, v);
}

document.addEventListener("click", (e) => {
  const el = (sel) => e.target.closest(sel);
  let b;
  if ((b = el("[data-ordine]"))) { s.ordine = b.dataset.ordine; memoria.set("ordine", s.ordine); disegna(); document.querySelector(`[data-ordine="${s.ordine}"]`)?.focus(); }
  else if ((b = el("[data-riga]")) && larga.matches) { e.preventDefault(); s.scelto = b.dataset.riga; disegna(); document.querySelector(`[data-apri="${CSS.escape(s.scelto)}"]`)?.focus({ preventScroll: true }); }
  else if ((b = el("[data-passo]"))) {
    const i = $("q"), v = Math.max(1.01, (C.leggiQuota(i.value) ?? trova(i.dataset.quota)?.quota ?? 2) + Number(b.dataset.passo));
    i.value = C.quota(v); cambiaQuota(i, Math.round(v * 100) / 100);
  } else if ((b = el("[data-segna]"))) {
    const k = b.dataset.segna, c = trova(k);
    if (!c) return;
    if (segnata(c)) togli(k);
    else {
      const campo = $("puntata"), puntata = C.leggiEuro(campo.value);
      if (campo.value.trim() && !puntata) { campo.setAttribute("aria-invalid", "true"); campo.focus(); return; }
      s.puntata = puntata; memoria.set("puntata", puntata);
      salvaRegistro([...s.registro.filter((g) => chiave(g) !== k), { id: c.id, lato: c.lato, inizio: c.inizio, gioca: c.gioca, contro: c.contro, p: c.p, quota: s.quote[k] ?? c.quota, puntata, vinta: null, mod: Date.now() }]);
      sincronizzaRegistro().then(ridisegna);
    }
    disegna(); document.querySelector("[data-segna]")?.focus({ preventScroll: true });
  } else if ((b = el("[data-togli]"))) { togli(b.dataset.togli); disegna();
  } else if (el("[data-salva]")) {
    const t = $("token").value.trim();
    if (!t) return $("token").focus();
    memoria.set("token", t); dimentica(); s.doc = null; s.errore = null; location.hash = "#oggi"; disegna(true); aggiorna();
  } else if (el("[data-scollega]")) {
    // le scommesse non ancora salvate online non si buttano
    const salvate = !s.erroreRegistro && !s.errore;
    for (const k of ["token", "dati", ...(salvate ? ["registro"] : [])]) try { localStorage.removeItem(`pingpong-${k}`); } catch { /* niente da togliere */ }
    dimentica(); s.doc = null; s.errore = null; if (salvate) s.registro = []; disegna(true);
  }
});
document.addEventListener("input", (e) => { if (e.target.id === "q") cambiaQuota(e.target, C.leggiQuota(e.target.value)); });
addEventListener("hashchange", () => disegna(true));
larga.addEventListener("change", () => disegna());
document.addEventListener("visibilitychange", () => { if (!document.hidden) aggiorna(); });
setInterval(() => { if (!document.hidden) aggiorna(); }, 120000);
disegna(); aggiorna();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
