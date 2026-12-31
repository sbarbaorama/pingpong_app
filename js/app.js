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
  const testo = t ? `Riuscito il ${C.perc(t.riusciti)} dei consigli, previsto il ${C.perc(t.previsto)}.` : "Non ci sono ancora risultati.";
  return `<p class="avviso"><strong>In prova, non puntare.</strong> ${testo}</p>`;
}

function statoVecchio() {
  const min = Math.round((adesso() - s.doc.quote_ts) / 60);
  return `<div class="avviso"><strong>Consigli sospesi.</strong> Le ultime quote sono di ${min < 120 ? `${min} minuti` : `${Math.round(min / 60)} ore`} fa e potrebbero essere cambiate. Tornano da soli quando la VM ricomincia a raccogliere.</div>`;
}

function vistaOggi() {
  const lista = C.giocabili(s.doc, adesso()), ff = C.fasce(s.doc), n = lista.length;
  const ordinati = s.ordine === "prob" ? [...lista].sort((a, b) => b.p - a.p) : lista;
  const titolo = `<h1>${n ? `${n} ${n === 1 ? "consiglio" : "consigli"}` : "Nessun consiglio ora"}</h1>`;
  if (!n) {
    const vecchio = adesso() - s.doc.quote_ts > C.VECCHIE;
    return `<div class="pila vuota">${titolo}${vecchio ? statoVecchio() : `<p>Ho valutato ${s.doc.valutate} partite e nessuna ha una quota abbastanza alta. Le quote si aggiornano ogni 20 minuti.</p>`}</div>`;
  }
  const scelto = ordinati.find((c) => chiave(c) === s.scelto) ?? ordinati[0];
  const righe = ordinati.map((c) => {
    const k = chiave(c), qui = larga.matches && c === scelto;
    return `<tr data-riga="${esc(k)}"${qui ? ' class="scelta"' : ""}><td class="o">${ore(c.inizio)}${giorno(c.inizio) === giorno(adesso()) ? "" : `<br>${giorno(c.inizio)}`}</td>
<th scope="row" class="g"><a href="#partita/${encodeURIComponent(k)}" data-apri="${esc(k)}"${qui ? ' aria-current="true"' : ""}><b>${esc(c.gioca)}</b><span>contro ${esc(breve(c.contro, c.gioca))}${segnata(c) ? ', <em>segnata</em>' : ""}</span></a></th>
<td class="q">${C.quota(c.quota)}</td><td class="p">${C.perc(c.p)}</td></tr>`;
  }).join("");
  const bottone = (id, t) => `<button data-ordine="${id}" aria-pressed="${s.ordine === id}">${t}</button>`;
  return `<div class="due"><section class="elenco" aria-label="Consigli"><div class="cima"><div class="titolo">${titolo}<div class="ordina" role="group" aria-label="Ordina">${bottone("ora", "Per orario")}${bottone("prob", "Più probabili")}</div></div>${avvisoProva()}</div>
<div class="scorre" data-scorre="elenco"><table class="lista"><thead><tr><th scope="col" class="o">Ore</th><th scope="col" class="g">Gioca</th><th scope="col" class="q">Quota</th><th scope="col" class="p">Previsto</th></tr></thead><tbody>${righe}</tbody></table></div></section>
${larga.matches ? scheda(scelto, ff) : ""}</div>`;
}

const chiave = (c) => `${c.id}-${c.lato}`;

// Una riga del confronto: a sinistra chi giocare, a destra l'avversario.
const confronto = (nome, a, b) => `<tr><td>${a}</td><th scope="row">${nome}</th><td>${b}</td></tr>`;
const testate = (c) => `<thead><tr><th scope="col">${esc(cognome(c.gioca))}</th><td></td><th scope="col">${esc(cognome(c.contro))}</th></tr></thead>`;

function forma(f) {
  if (!f.giocate) return '<span class="muto">nessuna partita</span>';
  return `<b class="dato">${C.perc(f.vinte / f.giocate)}</b><span class="sotto">${f.vinte} su ${f.giocate}</span><span class="asta"><i style="width:${(f.vinte / f.giocate) * 100}%"></i></span>`;
}
const serie = (u) => (u ? `<span class="serie" role="img" aria-label="${[...u].map((x) => (x === "V" ? "vinta" : "persa")).join(", ")}">${[...u].map((x) => `<i class="${x === "V" ? "v" : ""}">${x}</i>`).join("")}</span>` : "–");

function scheda(c, ff) {
  const f = C.finora(ff, c.p), serve = 1 / c.quota, k = chiave(c), q = s.quote[k] ?? c.quota, b = c.scontri, segn = segnata(c);
  const misura = (nome, v, classe = "") => `<div class="misura ${classe}"><dt>${nome}</dt><dd>${v == null ? '<span class="muto">pochi dati</span>' : `<span class="asta"><i style="width:${v * 100}%"></i><u style="left:${serve * 100}%"></u></span><b>${C.perc(v)}</b>`}</dd></div>`;
  const giudizio = !f ? "Mancano consigli passati simili per controllare questa previsione."
    : f.riusciti >= serve ? "Anche i consigli simili passati sono riusciti abbastanza spesso per questa quota."
    : "I consigli simili passati sono riusciti meno di quanto serve a questa quota.";
  const persi = b.giocati - b.vinti;
  const ultimi = b.ultimi.map(([t, io, lui]) => `<tr><td class="${io > lui ? "vince" : ""}">${io}</td><th scope="row">${giorno(t)}</th><td class="${lui > io ? "vince" : ""}">${lui}</td></tr>`).join("");
  return `<article class="scheda" aria-label="Partita scelta"><div class="scorre" data-scorre="${esc(k)}">
<header class="eroe"><div><h1><span>Gioca</span> ${esc(c.gioca)}</h1><p>contro <strong>${esc(c.contro)}</strong>, <span class="ore">ore ${quando(c.inizio)}</span></p></div><p class="perc">${C.perc(c.p)}<span>previsto</span></p></header>
<section class="decidi"><dl>${misura("Previsto dal modello", c.p, "modello")}${misura("Consigli simili riusciti", f?.riusciti)}${misura(`Serve a quota ${C.quota(c.quota)}`, serve, "serve")}</dl>
<p>${giudizio} La quota minima per giocarla è <strong>${C.quota(c.minima)}</strong>.</p></section>
<div class="storia"><section><h2>Stato di forma</h2><table class="faccia">${testate(c)}<tbody>${confronto("Vinte in 30 giorni", forma(c.forma), forma(c.forma_contro))}${confronto("Ultime partite<span>la più recente a sinistra</span>", serie(c.forma.ultime), serie(c.forma_contro.ultime))}${confronto("Quota bet365", C.quota(c.quota), C.quota(c.quota_contro))}</tbody></table></section>
<section><h2>Scontri diretti${ultimi ? ' <span>partite vinte, poi set per data</span>' : ""}</h2>${b.giocati ? `<table class="faccia set">${testate(c)}<tbody><tr class="somma"><td><b class="dato">${b.vinti}</b></td><th scope="row">Vinti in totale<span class="asta"><i style="width:${(b.vinti / b.giocati) * 100}%"></i></span></th><td><b class="dato">${persi}</b></td></tr>${ultimi}</tbody></table>` : '<p class="muto">Non si sono mai incontrati nei dati raccolti.</p>'}</section></div></div>
<section class="registra" aria-label="Registro">${segn ? `<p><strong>Segnata</strong> a quota ${C.quota(segn.quota)}, ${segn.puntata ? `puntata ${C.euro(segn.puntata)}` : "senza soldi"}.</p>`
    : `<label for="q">La tua quota<input id="q" inputmode="decimal" autocomplete="off" value="${C.quota(q)}" data-quota="${esc(k)}"></label><label for="puntata">Puntata in €<input id="puntata" inputmode="decimal" autocomplete="off" placeholder="prova" value="${s.puntata ? C.quota(s.puntata) : ""}"></label><div id="verdetto" aria-live="polite">${verdetto(c, q)}</div>`}
<button class="${segn ? "secondario" : "primario"}" data-segna="${esc(k)}">${segn ? "Togli dal registro" : "Segna nel registro"}</button></section></article>`;
}

function verdetto(c, q) {
  if (q == null) return '<span class="no">Scrivi una quota maggiore di 1</span>';
  return q >= c.minima ? `Valore previsto ${segnoIntero(C.valore(c.p, q))}` : `<span class="no">Troppo bassa, serve ${C.quota(c.minima)}</span>`;
}
const segnoIntero = (x) => `${x < 0 ? "−" : "+"}${Math.abs(Math.round(x * 100))}%`;

function vistaPartita(k) {
  const c = C.giocabili(s.doc, adesso()).find((x) => chiave(x) === k);
  return `<div class="pila stretta"><a class="indietro" href="#oggi"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 4 6 9l5 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>Oggi</a>${c ? scheda(c, C.fasce(s.doc)) : "<p>Questo consiglio non è più valido: la partita è iniziata oppure la quota è scesa.</p>"}</div>`;
}

function vistaRendimento() {
  const d = s.doc, ff = C.fasce(d), t = C.totale(ff), st = d.storico, nu = d.nuovo, b = C.bilancio(s.registro), mie = s.registro.filter((g) => !g.tolta).sort((x, y) => y.inizio - x.inizio);
  const intervallo = (x) => (x.roi_min != null ? `Fra ${C.segno(x.roi_min)} e ${C.segno(x.roi_max)}, con un margine del 90%` : "Troppo pochi per un margine");
  const riga = (n, nota, v) => `<div class="riga"><div><strong>${n}</strong><div class="muto">${nota}</div></div><strong class="n">${v}</strong></div>`;
  const fascia = (f) => (f.da === 0 ? `Fino a ${C.perc(f.a)}` : f.a === 1 ? `Oltre ${C.perc(f.da)}` : `${Math.round(f.da * 100)}-${C.perc(f.a)}`);
  const cella = (f, n) => `<tr><th scope="row">${n}</th><td>${C.perc(f.previsto)}</td><td>${C.perc(f.riusciti)}</td><td>${C.migliaia(f.n)}</td></tr>`;
  const avanti = Math.min(nu.partite / 1000, 1) * 100;
  const rec = d.recenti.map((r) => `<tr><th scope="row">${quando(r.inizio)}<br><strong>${esc(r.gioca)}</strong></th><td>${C.perc(r.p)}</td><td>${C.quota(r.quota)}</td><td>${r.vinta ? "Vinta" : "Persa"}</td></tr>`).join("");
  return `<div class="pila"><h1>Rendimento</h1><div class="colonne"><div class="pila">
<section class="carta"><h2>Il tuo registro</h2>${b.chiuse ? riga(`Vinte ${b.vinte} su ${b.chiuse}`, `${b.segnate - b.chiuse} in attesa. Come se puntassi sempre la stessa cifra`, C.segno(b.roi)) + (b.puntati ? riga("Con le tue puntate", `${C.euro(b.puntati)} puntati`, `${b.guadagno > 0 ? "+" : ""}${C.euro(b.guadagno)}`) : "") : `<p class="muto">${b.segnate ? `${b.segnate} in attesa del risultato.` : "Segna un consiglio dalla sua scheda per seguirlo qui."}</p>`}${s.erroreRegistro ? `<p class="avviso">${esc(s.erroreRegistro)}</p>` : ""}</section>
${mie.length ? `<section class="pila stretta"><table><thead><tr><th scope="col">Le tue giocate</th><th scope="col">Quota</th><th scope="col">Puntata</th><th scope="col">Esito</th></tr></thead><tbody>${mie.slice(0, 50).map((g) => `<tr><th scope="row">${quando(g.inizio)}<br><strong>${esc(g.gioca)}</strong><br><button class="link" data-togli="${esc(chiave(g))}" aria-label="Togli ${esc(g.gioca)}">Togli</button></th><td>${C.quota(g.quota)}</td><td>${g.puntata ? C.euro(g.puntata) : "prova"}</td><td>${g.vinta == null ? "in attesa" : g.vinta ? "Vinta" : "Persa"}</td></tr>`).join("")}</tbody></table>${mie.length > 50 ? '<p class="piccolo muto">Qui le ultime 50. Il rendimento le conta tutte.</p>' : ""}</section>` : ""}
${rec ? `<section class="pila stretta"><h2>Ultimi consigli conclusi</h2><table><thead><tr><th scope="col">Gioca</th><th scope="col">Previsto</th><th scope="col">Quota</th><th scope="col">Esito</th></tr></thead><tbody>${rec}</tbody></table></section>` : ""}</div><div class="pila">
<section class="carta pila stretta"><h2>Verifica con quote prima della partita</h2><div><strong class="n">${C.migliaia(nu.partite)}</strong> di circa 1.000 partite</div><div class="asta"><i style="width:${avanti}%"></i></div>
${nu.consigli ? riga("Rendimento dei consigli", `${nu.consigli} consigli. ${intervallo(nu)}`, C.segno(nu.roi)) : '<p class="muto">I primi risultati arrivano poche ore dopo i primi consigli.</p>'}</section>
${t ? `<section class="pila stretta"><h2>Le percentuali si avverano?</h2><table><thead><tr><th scope="col">Previsto</th><th scope="col">Media</th><th scope="col">Riusciti</th><th scope="col">Consigli</th></tr></thead><tbody>${ff.map((f) => cella(f, fascia(f))).join("")}${cella(t, "<strong>Tutti</strong>")}</tbody></table></section>` : ""}
${st.consigli ? `<section class="carta"><h2>Dati passati, dal 25 ottobre</h2>${riga("Seguendo i consigli", `${C.migliaia(st.consigli)} consigli. ${intervallo(st)}`, C.segno(st.roi))}${riga("Giocando tutto", "Il costo medio delle quote", C.segno(st.roi_tutte))}<p class="piccolo muto">Queste quote sono state scaricate quasi tutte dopo le partite: contano meno di quelle nuove.</p></section>` : ""}</div></div></div>`;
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
  const pos = Object.fromEntries([...document.querySelectorAll("[data-scorre]")].map((x) => [x.dataset.scorre, x.scrollTop]));
  document.body.className = vista;
  let html;
  if (vista === "impostazioni") html = vistaImpostazioni();
  else if (!s.doc) html = s.errore ? `<div class="pila"><p class="avviso">${esc(s.errore)}</p><a class="indietro" href="#impostazioni">Impostazioni</a></div>` : "<p>Carico i consigli…</p>";
  else {
    html = { oggi: vistaOggi, rendimento: vistaRendimento, raccolta: vistaRaccolta, partita: () => vistaPartita(decodeURIComponent(arg ?? "")) }[vista]();
    if (s.errore) html = `<p class="avviso errore">${esc(s.errore)} <a href="#impostazioni">Impostazioni</a></p>${html}`;
  }
  $("vista").innerHTML = html;
  for (const x of document.querySelectorAll("[data-scorre]")) x.scrollTop = pos[x.dataset.scorre] ?? 0;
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

function scegli(k) {
  s.scelto = k; disegna();
  document.querySelector(`[data-apri="${CSS.escape(k)}"]`)?.focus();
}

document.addEventListener("click", (e) => {
  const el = (sel) => e.target.closest(sel);
  let b;
  if ((b = el("[data-ordine]"))) { s.ordine = b.dataset.ordine; memoria.set("ordine", s.ordine); disegna(); document.querySelector(`[data-ordine="${s.ordine}"]`)?.focus(); }
  else if ((b = el("[data-riga]")) && larga.matches) { e.preventDefault(); scegli(b.dataset.riga);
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
// Nella lista del computer le frecce passano da una partita all'altra.
document.addEventListener("keydown", (e) => {
  const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key], riga = e.target.closest?.("[data-riga]");
  if (!passo || !riga || !larga.matches) return;
  e.preventDefault();
  const vicina = passo > 0 ? riga.nextElementSibling : riga.previousElementSibling;
  if (vicina) scegli(vicina.dataset.riga);
});
addEventListener("hashchange", () => disegna(true));
larga.addEventListener("change", () => disegna());
document.addEventListener("visibilitychange", () => { if (!document.hidden) aggiorna(); });
setInterval(() => { if (!document.hidden) aggiorna(); }, 120000);
disegna(); aggiorna();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
