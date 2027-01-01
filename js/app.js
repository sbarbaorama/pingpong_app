import * as C from "./calc.js";
import { leggi, leggiClassifica, sincronizza, dimentica, spiega } from "./repo.js";
import { racchetta, pallina } from "./disegni.js";

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const memoria = {
  get: (k, alt) => { try { return JSON.parse(localStorage.getItem(`pingpong-${k}`)) ?? alt; } catch { return alt; } },
  set: (k, v) => { try { localStorage.setItem(`pingpong-${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
const s = { doc: memoria.get("dati", null), classifica: memoria.get("classifica", null), erroreClassifica: null, quale: "nostra", lega: memoria.get("lega", C.SETKA), cerca: "", errore: null, erroreRegistro: null, puntata: memoria.get("puntata", null), ordine: memoria.get("ordine", "ora"), scelto: null, quante: memoria.get("quante", 2), gambe: [], quotaMia: null, registro: memoria.get("registro", []) };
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

// La fascia illustrata: sul telefono c'è in ogni pagina, sul computer dove non ci sono la lista e la scheda.
const alto = (titolo, nota = "") => `<header class="alto"><h1>${titolo}</h1>${nota ? `<p>${nota}</p>` : ""}${racchetta(132, larga.matches ? "rosso" : "nero")}${pallina(34)}</header>`;
const quoteDelle = () => `Quote delle ${quando(s.doc.quote_ts)}`;
const versoGiocatore = (n) => `#giocatore/${encodeURIComponent(n)}`;
// I due campionati non si mescolano: consigli, bolletta, registro e rendimento sono sempre di quello scelto.
const LEGHE = { [C.SETKA]: "Setka Cup", [C.LIGA]: "Liga Pro" };
const prova = () => s.lega === C.LIGA;
const dati = () => C.campionato(s.doc, s.lega);
const giocatori = (lega) => (lega === C.LIGA ? s.classifica.liga_pro : s.classifica.giocatori) ?? [];
const campionati = () => `<div class="ordina leghe" role="group" aria-label="Campionato">${Object.entries(LEGHE).map(([k, t]) => `<button data-lega="${k}" aria-pressed="${s.lega === k}">${t}${k === C.LIGA ? "<small>di prova</small>" : ""}</button>`).join("")}</div>`;
function cambiaLega(k) {
  if (k === s.lega) return;
  Object.assign(s, { lega: k, gambe: [], scelto: null, quotaMia: null });
  memoria.set("lega", k);
}
const posto = (p) => (p ? `<i class="posto">${p}°</i>` : "");
const mondiale = (m) => (m ? `<span class="mondo">ITTF ${m.pos}° (${esc(m.paese)})</span>` : "");
const esito = (v) => (v == null ? "in attesa" : `<span class="esito${v ? " v" : ""}">${v ? "Vinta" : "Persa"}</span>`);

const chiave = (c) => `${c.id}-${c.lato}`;

// All'apertura la bolletta è vuota. «Da 2» e «Da 3» mettono quella consigliata (gambe null), che poi si cambia a mano.
function gambe(lista) {
  const g = s.gambe ? lista.filter((c) => s.gambe.includes(chiave(c))) : C.solidi(lista).slice(0, s.quante);
  return g.sort((a, b) => a.inizio - b.inizio);
}
const idBolletta = (g) => g.map(chiave).sort().join("_");

function avvisoProva() {
  const d = dati(), st = d.storico;
  if (prova()) return `<p class="avviso"><strong>Solo di prova, non puntare.</strong> ${st.n ? `In Liga Pro il modello ${st.previsto - st.riusciti > .02 ? "è troppo ottimista" : "è meno provato"}: nei dati passati prevedeva il ${C.perc(st.previsto)} e ne sono riusciti il ${C.perc(st.riusciti)}.` : "In Liga Pro il modello è meno provato."}</p>`;
  if (C.confermata(d)) return "";
  const b = d.storico.bollette?.[s.quante];
  const testo = b?.n ? `Nei dati passati le bollette da ${s.quante} sono uscite il ${C.perc(b.riusciti)} delle volte, con un rendimento del ${C.segno(b.roi)}.` : "Non ci sono ancora risultati.";
  return `<p class="avviso"><strong>In prova, non puntare.</strong> ${testo}</p>`;
}

function senzaLega() {
  return `<div class="pila vuota">${alto("Liga Pro", "Di prova")}${campionati()}<p>I consigli di prova della Liga Pro li calcola la VM, che va aggiornata. Collegati e lancia:</p><pre>cd ~/pingpong && bash deploy/aggiorna.sh</pre><p>Compaiono qui da soli entro pochi minuti.</p></div>`;
}

function vecchiaVersione() {
  return `<div class="pila vuota">${alto("Aggiorna la VM")}<p>I nuovi consigli, con i favoriti solidi e le bollette, li calcola la VM. Collegati e lancia:</p><pre>cd ~/pingpong && bash deploy/aggiorna.sh</pre><p>Compaiono qui da soli entro pochi minuti.</p></div>`;
}

function statoVecchio() {
  const min = Math.round((adesso() - s.doc.quote_ts) / 60);
  return `<div class="avviso"><strong>Consigli sospesi.</strong> Le ultime quote sono di ${min < 120 ? `${min} minuti` : `${Math.round(min / 60)} ore`} fa e potrebbero essere cambiate. Tornano da soli quando la VM ricomincia a raccogliere.</div>`;
}

// Sul telefono la scheda sta in un'altra pagina: sotto ogni partita ci sono i numeri principali e la porta per aprirla.
function cifre(c, k) {
  const v = (f) => (f.giocate ? C.perc(f.vinte / f.giocate) : "–"), b = c.scontri;
  return `<tr class="cifre" data-riga="${esc(k)}"><td colspan="4"><a href="#partita/${encodeURIComponent(k)}" aria-label="Statistiche di ${esc(c.gioca)} contro ${esc(c.contro)}"><span>Vinte in 30 giorni<b>${v(c.forma)} e ${v(c.forma_contro)}</b></span><span>Scontri<b>${b.giocati ? `${b.vinti}-${b.giocati - b.vinti}` : "nessuno"}</b></span><strong>Statistiche${freccia("m6 4 5 5-5 5")}</strong></a></td></tr>`;
}

function vistaOggi() {
  if (s.doc.v !== 2) return vecchiaVersione();
  const d = dati();
  if (!d) return senzaLega();
  const lista = C.giocabili(d, adesso()), ff = C.fasce(d), n = lista.length;
  const ordinati = s.ordine === "prob" ? C.solidi(lista) : lista, g = gambe(lista);
  const titolo = n ? `${n} ${n === 1 ? "favorito" : "favoriti"}` : "Nessun favorito ora";
  if (!n) {
    const vecchio = adesso() - s.doc.quote_ts > C.VECCHIE;
    return `<div class="pila vuota">${alto(titolo, larga.matches ? "" : quoteDelle())}${campionati()}${prova() ? avvisoProva() : ""}${vecchio ? statoVecchio() : `<p>Ho valutato ${d.valutate} partite e nessuna ha un favorito con almeno il ${C.perc(s.doc.soglia)} e quota ${C.quota(s.doc.quota_min)}. Le quote si aggiornano ogni 20 minuti.</p>`}</div>`;
  }
  const scelto = ordinati.find((c) => chiave(c) === s.scelto) ?? ordinati[0];
  const righe = ordinati.map((c) => {
    const k = chiave(c), qui = larga.matches && c === scelto, segni = [c.in_forma && "in forma", C.riposato(c) && "più riposato"].filter(Boolean).join(", ");
    return `<tr data-riga="${esc(k)}"${qui ? ' class="scelta"' : ""}><td class="o">${ore(c.inizio)}${giorno(c.inizio) === giorno(adesso()) ? "" : `<br>${giorno(c.inizio)}`}</td>
<th scope="row" class="g"><a href="#partita/${encodeURIComponent(k)}" data-apri="${esc(k)}"${qui ? ' aria-current="true"' : ""}><b>${esc(c.gioca)}${posto(c.pos)}</b><span>contro ${esc(breve(c.contro, c.gioca))}${posto(c.pos_contro)}</span><span class="gara">${LEGHE[s.lega]}${segni ? `, <em>${segni}</em>` : ""}</span></a></th>
<td class="p"><div><span class="quota">quota<b>${C.quota(c.quota)}</b></span>${racchetta(38, "rosso", C.perc(c.p), 74)}</div></td><td class="b"><label><input type="checkbox" data-gamba="${esc(k)}" aria-label="${esc(c.gioca)} in bolletta"${g.includes(c) ? " checked" : ""}></label></td></tr>${larga.matches ? "" : cifre(c, k)}`;
  }).join("");
  const bottone = (id, t) => `<button data-ordine="${id}" aria-pressed="${s.ordine === id}">${t}</button>`;
  return `<div class="due">${larga.matches ? "" : alto(titolo, quoteDelle()) + campionati()}${vistaBolletta(g)}<section class="elenco" aria-label="Consigli"><div class="cima">${larga.matches ? campionati() : ""}<div class="titolo">${larga.matches ? `<h1>${titolo}</h1>` : "<h2>Partite</h2>"}<div class="ordina" role="group" aria-label="Ordina">${bottone("ora", "Per orario")}${bottone("prob", "Più solidi")}</div></div>${avvisoProva()}</div>
<div class="scorre" data-scorre="elenco"><table class="lista"><thead><tr><th scope="col" class="o">Ore</th><th scope="col" class="g">Gioca</th><th scope="col" class="p">Previsto</th><th scope="col" class="b">Gioco</th></tr></thead><tbody>${righe}</tbody></table></div></section>
${larga.matches ? scheda(scelto, ff) : ""}</div>`;
}

function vistaBolletta(g) {
  const { p, quota } = C.bolletta(g), id = idBolletta(g), segn = s.registro.find((x) => !x.tolta && x.gambe && x.id === id);
  const mia = s.quotaMia?.id === id ? s.quotaMia.v : quota;
  const scelta = (n) => `<button data-quante="${n}" aria-pressed="${!s.gambe && s.quante === n}">Da ${n}</button>`;
  const nomi = g.map((c) => `<li>${racchetta(24, "rosso")}<span><a href="#partita/${encodeURIComponent(chiave(c))}" data-riga="${esc(chiave(c))}">${esc(cognome(c.gioca))}</a>${ore(c.inizio)}, quota ${C.quota(c.quota)}</span></li>`).join("");
  return `<section class="bolletta" aria-label="Bolletta"><div class="capo"><h2>Bolletta${prova() ? " di prova" : ""}</h2><div class="ordina" role="group" aria-label="Bolletta consigliata">${scelta(2)}${scelta(3)}</div></div>
${g.length ? `<ul>${nomi}</ul><p class="esce"><b>${C.perc(p)}</b><span>${g.length === 1 ? "previsto" : "che esca"}</span></p>
${segn ? `<p class="fatta"><strong>Segnata</strong> a quota ${C.quota(segn.quota)}, ${segn.puntata ? `puntata ${C.euro(segn.puntata)}` : "senza soldi"}${segn.inviata ? ", inviata a BankBet" : ""}.</p>`
    : `<div class="campi"><label for="q">Quota<input id="q" inputmode="decimal" autocomplete="off" value="${mia == null ? "" : C.quota(mia)}" data-quota="${esc(id)}"></label>${prova() ? "" : `<label for="puntata">Puntata €<input id="puntata" inputmode="decimal" autocomplete="off" placeholder="prova" value="${s.puntata ? C.quota(s.puntata) : ""}"></label>`}</div>`}
<button class="${segn ? "secondario" : "primario"}" data-segna>${segn ? "Togli" : "Segna"}</button>${prova() || (segn && !segn.puntata) ? "" : `<button class="secondario" data-invia>${segn?.inviata ? "Invia di nuovo" : "Invia a BankBet"}</button>`}` : '<p class="vuoto">Spunta le partite nella lista, oppure tocca «Da 2» o «Da 3» per quelle consigliate.</p>'}</section>`;
}

// Una riga del confronto: a sinistra chi giocare, a destra l'avversario.
const confronto = (nome, a, b) => `<tr><td>${a}</td><th scope="row">${nome}</th><td>${b}</td></tr>`;

function forma(f) {
  if (!f.giocate) return '<span class="muto">nessuna partita</span>';
  return `<b class="dato">${C.perc(f.vinte / f.giocate)}</b><span class="sotto">${f.vinte} su ${f.giocate}</span>`;
}
const serie = (u) => (u ? `<span class="serie" role="img" aria-label="${[...u].map((x) => (x === "V" ? "vinta" : "persa")).join(", ")}">${[...u].map((x) => `<i class="${x === "V" ? "v" : ""}">${x}</i>`).join("")}</span>` : "–");

function fa(t) {
  if (!t) return "–";
  const h = (adesso() - t) / 3600, m = Math.max(1, Math.round(h * 60));
  return m < 60 ? `${m} min fa` : h < 48 ? `${Math.round(h)} ${Math.round(h) === 1 ? "ora" : "ore"} fa` : `${Math.round(h / 24)} giorni fa`;
}

// Risultato, avversario, da quanto è finita e punti set per set. Senza l'ora di fine vale quella di inizio.
function ultimaGara(f) {
  const g = f.gara;
  if (!g) return fa(f.ultima);
  const [io, lui] = g.set;
  return `${io > lui ? "Vinta" : "Persa"} ${io}-${lui}<span class="sotto">${g.fine ? "" : "iniziata "}${fa(g.fine ?? g.inizio)}, ${io > lui ? "su" : "contro"} ${esc(breve(g.contro, ""))}</span><span class="sotto">${g.punti.map((x) => `<span class="set1">${x.join("-")}</span>`).join(" ")}</span>`;
}

// Le giocate del registro sui due atleti: quante volte vincenti o perdenti, e una per una con l'esito.
function mie(c) {
  const gg = C.mieGiocate(s.registro, [c.gioca, c.contro], s.lega), titolo = "<h2>Le tue giocate</h2>";
  if (!gg.length) return `<section class="mie vuote">${titolo}<p class="muto">Non hai mai giocato né ${esc(c.gioca)} né ${esc(c.contro)}.</p></section>`;
  const una = (n, x, y) => `${n} ${n === 1 ? x : y}`;
  const cella = (ll) => { const k = C.conta(ll), att = k.n - k.vinte - k.perse; return k.n ? `<b class="dato">${una(k.n, "volta", "volte")}</b><span class="sotto">${[k.vinte && una(k.vinte, "vinta", "vinte"), k.perse && una(k.perse, "persa", "perse"), att && `${att} in attesa`].filter(Boolean).join(", ")}</span>` : '<span class="muto">mai</span>'; };
  const su = (n) => cella(gg.filter((g) => g.gioca === n)), contro = (n) => cella(gg.filter((g) => g.contro === n));
  const chi = (n) => (n === c.gioca ? racchetta(13, "rosso") : n === c.contro ? racchetta(13, "gomma") : "");
  const righe = gg.map((g) => `<tr><td>${giorno(g.inizio)}</td><th scope="row"><b>${chi(g.gioca)}${esc(cognome(g.gioca))}</b><span>contro ${chi(g.contro)}${esc(cognome(g.contro))}</span></th><td>${g.vinta == null ? '<span class="muto">in attesa</span>' : esito(g.vinta)}</td></tr>`), prime = larga.matches ? righe.length : 5, altre = righe.length - prime;
  return `<section class="mie">${titolo}<div class="coppia"><table class="faccia"><thead><tr><th scope="col">${racchetta(16, "rosso")}${esc(breve(c.gioca, c.contro))}</th><td></td><th scope="col">${racchetta(16, "gomma")}${esc(breve(c.contro, c.gioca))}</th></tr></thead><tbody>${confronto("Giocato vincente", su(c.gioca), su(c.contro))}${confronto("Giocato perdente<span>hai scelto l'avversario</span>", contro(c.gioca), contro(c.contro))}</tbody></table>
<div class="elencomie" data-scorre="mie-${esc(chiave(c))}"><table><thead><tr><th scope="col">Data</th><th scope="col">Hai giocato</th><th scope="col">Esito</th></tr></thead><tbody>${righe.slice(0, prime).join("")}</tbody></table>${altre > 0 ? `<details data-aperto="${esc(chiave(c))}"><summary>${altre === 1 ? "Un'altra giocata" : `Altre ${altre} giocate`}</summary><table><tbody>${righe.slice(prime).join("")}</tbody></table></details>` : ""}</div></div></section>`;
}

function scheda(c, ff) {
  const f = C.finora(ff, c.p), serve = 1 / c.quota, k = chiave(c), b = c.scontri, dentro = gambe(C.giocabili(dati(), adesso())).some((x) => chiave(x) === k);
  const misura = (nome, v, classe = "") => `<div class="misura ${classe}"><dt>${nome}</dt><dd>${v == null ? '<span class="muto">pochi dati</span>' : `<span class="asta"><i style="width:${v * 100}%"></i><u style="left:${serve * 100}%"></u></span><b>${C.perc(v)}</b>`}</dd></div>`;
  const giudizio = f ? `Su 100 consigli simili ne sono riusciti ${Math.round(f.riusciti * 100)}. A questa quota ne servono ${Math.round(serve * 100)} per andare in pari.` : "Mancano consigli passati simili per controllare questa previsione.";
  const persi = b.giocati - b.vinti;
  const ultimi = b.ultimi.map(([t, io, lui]) => `<li${io > lui ? ' class="v"' : ""}><b>${io}-${lui}</b>${giorno(t)}</li>`).join("");
  // il nome si stringe quanto serve perché la parola più lunga stia accanto alla racchetta
  const rango = (n, p, m) => (p ? `<p><a href="${versoGiocatore(n)}">${p}° in classifica</a>${m ? `<br>${mondiale(m)}` : ""}</p>` : m ? `<p>${mondiale(m)}</p>` : "");
  const nome = (n, tag) => `<${tag} class="nome" style="--l:${Math.max(6, ...n.split(" ").map((x) => x.length))}">${esc(n)}</${tag}>`;
  return `<article class="scheda" aria-label="Partita scelta"><div class="scorre" data-scorre="${esc(k)}">
<p class="gara">${LEGHE[s.lega]}${prova() ? ", di prova" : ""}, ore ${quando(c.inizio)}</p><header class="duello"><div class="meta">${nome(c.gioca, "h1")}<p>da giocare</p>${rango(c.gioca, c.pos, c.ittf)}<p class="q">quota <b>${C.quota(c.quota)}</b></p>${racchetta(200, "rosso", C.perc(c.p))}</div><div class="meta nera">${nome(c.contro, "p")}<p>avversario</p>${rango(c.contro, c.pos_contro, c.ittf_contro)}<p class="q">quota <b>${C.quota(c.quota_contro)}</b></p>${racchetta(200, "gomma", C.perc(1 - c.p))}</div>${pallina(48)}</header>
<section class="decidi"><dl>${misura("Previsto dal modello", c.p, "modello")}${misura("Consigli simili riusciti", f?.riusciti)}${misura(`Serve a quota ${C.quota(c.quota)}`, serve, "serve")}</dl>
<div class="giudizio"><p>${giudizio}</p><button class="secondario" data-gamba="${esc(k)}">${dentro ? "Togli dalla bolletta" : "Aggiungi alla bolletta"}</button></div></section>
<div class="storia"><section><h2>Stato di forma</h2><table class="faccia"><tbody>${confronto("Vinte in 30 giorni", forma(c.forma), forma(c.forma_contro))}${confronto("Ultime partite<span>la più recente a sinistra</span>", serie(c.forma.ultime), serie(c.forma_contro.ultime))}${confronto("Partite in 24 ore", c.forma.oggi, c.forma_contro.oggi)}${confronto("Ultima partita<span>punti di ogni set</span>", ultimaGara(c.forma), ultimaGara(c.forma_contro))}</tbody></table></section>
<section><h2>Scontri diretti</h2>${b.giocati ? `<div class="somma" role="img" aria-label="${esc(c.gioca)} ne ha vinti ${b.vinti}, ${esc(c.contro)} ${persi}"><b class="largo">${b.vinti}</b><span class="asta"><i style="width:${(b.vinti / b.giocati) * 100}%"></i></span><b class="largo">${persi}</b></div><ul class="set" aria-label="Ultimi scontri, in set">${ultimi}</ul>` : '<p class="muto">Non si sono mai incontrati nei dati raccolti.</p>'}</section></div>${mie(c)}</div></article>`;
}

const freccia = (d) => `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;

function vistaPartita(k) {
  if (s.doc.v !== 2) return vecchiaVersione();
  const d = dati(), lista = C.giocabili(d, adesso()), fila = s.ordine === "prob" ? C.solidi(lista) : lista, i = fila.findIndex((x) => chiave(x) === k), c = fila[i], g = gambe(lista);
  const passo = (x, nome, segno) => (x ? `<a href="#partita/${encodeURIComponent(chiave(x))}" aria-label="${nome}: ${esc(x.gioca)}">${freccia(segno)}</a>` : `<span class="fine">${freccia(segno)}</span>`);
  const { p, quota } = C.bolletta(g);
  return `<div class="pila stretta"><div class="indietro"><a href="#oggi">${freccia("M11 4 6 9l5 5")}Oggi</a>${c ? `<span class="passi">${passo(fila[i - 1], "Partita precedente", "M11 4 6 9l5 5")}${i + 1} di ${fila.length}${passo(fila[i + 1], "Partita successiva", "m7 4 5 5-5 5")}</span>` : ""}</div>${c ? scheda(c, C.fasce(d)) : "<p>Questo consiglio non è più valido: la partita è iniziata oppure la quota è cambiata.</p>"}</div>${g.length ? `<a class="barra" href="#oggi"><b>Bolletta</b><span>${g.length} ${g.length === 1 ? "partita" : "partite"}, ${C.perc(p)}, quota ${C.quota(quota)}</span><b>Vedi</b></a>` : ""}`;
}

// Quanto rende puntare 1 € su ogni segnale uscito, vinto o perso, senza scegliere.
function tuttiSegnali(nu, st) {
  const titolo = "<h2>1 € su ogni segnale</h2>";
  const prima = st.n ? `<p class="piccolo muto">Con la stessa regola sui dati passati, dal ${fmt({ day: "numeric", month: "long" }).format(st.dal * 1000)}: ${C.migliaia(st.n)} segnali, ${C.guadagno(st)} (${C.segno(st.roi)}).</p>` : "";
  if (!nu.n) return `<section class="carta">${titolo}<p class="muto">Nessun segnale concluso, per ora.</p>${prima}</section>`;
  const vinti = Math.round(nu.n * nu.riusciti), dato = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`;
  return `<section class="carta segnali">${titolo}<p class="resa"><b class="largo">${C.guadagno(nu)}</b><span>${nu.roi < 0 ? "persi" : "guadagnati"} finora, resa ${C.segno(nu.roi)}</span></p>
<dl>${dato("Segnali conclusi", C.migliaia(nu.n))}${dato("Vinti", C.migliaia(vinti))}${dato("Persi", C.migliaia(nu.n - vinti))}${dato("Puntati", `${C.migliaia(nu.n)} €`)}</dl>
<p class="piccolo muto">Conta ogni consiglio mostrato qui dal 31 dicembre 2026, giocato da solo alla sua ultima quota.${nu.n < 1000 ? ` ${nu.n === 1 ? "Un segnale è poco" : `${C.migliaia(nu.n)} segnali sono pochi`}: il risultato dipende ancora molto dalla fortuna.` : ""}</p>${prima}</section>`;
}

function vistaRendimento() {
  if (s.doc.v !== 2) return vecchiaVersione();
  const d = dati();
  if (!d) return senzaLega();
  const mio = s.registro.filter((g) => C.legaDi(g) === s.lega), ff = C.fasce(d), t = C.totale(ff), st = d.storico, nu = d.nuovo, b = C.bilancio(mio), mie = mio.filter((g) => !g.tolta).sort((x, y) => y.inizio - x.inizio);
  const prove = (x) => `<table><thead><tr><th scope="col">Giocando</th><th scope="col">Riusciti</th><th scope="col">Quota</th><th scope="col">Con 1 €</th></tr></thead><tbody>${[["Bollette da 2", x.bollette?.[2]], ["Bollette da 3", x.bollette?.[3]], ["Singole", x], ["Singole in forma", x.in_forma], ["Bollette da 2 su Telegram", x.inviate?.[2]], ["Bollette da 3 su Telegram", x.inviate?.[3]]].filter(([, m]) => m?.n).map(([n, m]) => `<tr><th scope="row">${n}<br><span class="muto">${C.migliaia(m.n)}${m.roi_min == null ? "" : `, resa fra ${C.segno(m.roi_min)} e ${C.segno(m.roi_max)}`}</span></th><td>${C.perc(m.riusciti)}</td><td>${C.quota(m.quota)}</td><td>${C.guadagno(m)}<span class="sotto">${C.segno(m.roi)}</span></td></tr>`).join("")}</tbody></table>`;
  const riga = (n, nota, v) => `<div class="riga"><div><strong>${n}</strong><div class="muto">${nota}</div></div><strong class="n">${v}</strong></div>`;
  const fascia = (f) => (f.da === 0 ? `Fino a ${C.perc(f.a)}` : f.a === 1 ? `Oltre ${C.perc(f.da)}` : `${Math.round(f.da * 100)}-${C.perc(f.a)}`);
  const cella = (f, n) => `<tr><th scope="row">${n}</th><td>${C.perc(f.previsto)}</td><td>${C.perc(f.riusciti)}</td><td>${C.migliaia(f.n)}</td></tr>`;
  const avanti = Math.min(nu.partite / 1000, 1) * 100;
  const rec = d.recenti.map((r) => `<tr><th scope="row">${quando(r.inizio)}<br><strong>${esc(r.gioca)}</strong></th><td>${C.perc(r.p)}</td><td>${C.quota(r.quota)}</td><td>${esito(r.vinta)}<span class="sotto">${C.euro(r.vinta ? r.quota - 1 : -1).replace(/^(?!−)/, "+")}</span></td></tr>`).join("");
  const spedite = (d.bollette ?? []).map((b) => `<tr><th scope="row">${b.giorno.slice(8)}/${b.giorno.slice(5, 7)}, da ${b.n}<br>${b.gambe.map((l) => `<strong>${esc(cognome(l.gioca))}</strong>${l.vinta == null ? "" : l.vinta ? " vinta" : " persa"}`).join("<br>")}</th><td>${C.perc(b.p)}</td><td>${C.quota(b.quota)}</td><td>${esito(b.vinta)}</td></tr>`).join("");
  return `<div class="pila">${alto("Rendimento", `Consigli e bollette di ${LEGHE[s.lega]}${prova() ? ", solo di prova" : ""}`)}${campionati()}<div class="colonne"><div class="pila">
${tuttiSegnali(nu, st)}
<section class="carta"><h2>Il tuo registro ${LEGHE[s.lega]}</h2>${b.chiuse ? riga(`Vinte ${b.vinte} su ${b.chiuse}`, `${b.segnate - b.chiuse} in attesa. Come se puntassi sempre la stessa cifra`, C.segno(b.roi)) + (b.puntati ? riga("Con le tue puntate", `${C.euro(b.puntati)} puntati`, `${b.guadagno > 0 ? "+" : ""}${C.euro(b.guadagno)}`) : "") : `<p class="muto">${b.segnate ? `${b.segnate} in attesa del risultato.` : "Segna una bolletta per seguirla qui."}</p>`}${s.erroreRegistro ? `<p class="avviso">${esc(s.erroreRegistro)}</p>` : ""}</section>
${mie.length ? `<section class="pila stretta"><table><thead><tr><th scope="col">Le tue giocate</th><th scope="col">Quota</th><th scope="col">Puntata</th><th scope="col">Esito</th></tr></thead><tbody>${mie.slice(0, 50).map((g) => `<tr><th scope="row">${quando(g.inizio)}<br>${g.gambe ? g.gambe.map((l) => `<strong>${esc(cognome(l.gioca))}</strong>${l.vinta == null ? "" : l.vinta ? " vinta" : " persa"}`).join("<br>") : `<strong>${esc(g.gioca)}</strong>`}<br><button class="link" data-togli="${esc(chiave(g))}" aria-label="Togli ${esc(g.gioca)}">Togli</button>${g.puntata && C.legaDi(g) === C.SETKA ? ` <button class="link" data-rinvia="${esc(chiave(g))}" aria-label="${g.inviata ? "Invia di nuovo" : "Invia"} ${esc(g.gioca)} a BankBet">${g.inviata ? "Invia di nuovo" : "Invia a BankBet"}</button>` : ""}</th><td>${C.quota(g.quota)}</td><td>${g.puntata ? C.euro(g.puntata) : "prova"}</td><td>${esito(g.vinta)}</td></tr>`).join("")}</tbody></table>${mie.length > 50 ? '<p class="piccolo muto">Qui le ultime 50. Il rendimento le conta tutte.</p>' : ""}</section>` : ""}
${rec ? `<section class="pila stretta"><h2>Ultimi consigli conclusi</h2><table><thead><tr><th scope="col">Gioca</th><th scope="col">Previsto</th><th scope="col">Quota</th><th scope="col">Esito</th></tr></thead><tbody>${rec}</tbody></table><p class="piccolo muto">Sotto l'esito c'è quanto rende 1 €. Quota e percentuale sono le ultime mostrate prima della partita. Non cambiano se cambi le soglie.</p></section>` : ""}
${spedite ? `<section class="pila stretta"><h2>Bollette mandate su Telegram</h2><table><thead><tr><th scope="col">Bolletta</th><th scope="col">Previsto</th><th scope="col">Quota</th><th scope="col">Esito</th></tr></thead><tbody>${spedite}</tbody></table></section>` : ""}</div><div class="pila">
<section class="carta pila stretta"><h2>Verifica con quote prima della partita</h2><div><strong class="n">${C.migliaia(nu.partite)}</strong> di circa 1.000 partite</div><div class="asta"><i style="width:${avanti}%"></i></div>
${nu.n ? prove(nu) : '<p class="muto">I primi risultati arrivano poche ore dopo i primi consigli.</p>'}</section>
${t ? `<section class="pila stretta"><h2>Le percentuali si avverano?</h2><table><thead><tr><th scope="col">Previsto</th><th scope="col">Media</th><th scope="col">Riusciti</th><th scope="col">Consigli</th></tr></thead><tbody>${ff.map((f) => cella(f, fascia(f))).join("")}${cella(t, "<strong>Tutti</strong>")}</tbody></table></section>` : ""}
${st.n ? `<section class="pila stretta"><h2>Dati passati, dal ${fmt({ day: "numeric", month: "long" }).format(st.dal * 1000)}</h2>${prove(st)}<p class="piccolo muto">La bolletta è quella con i primi consigli di ogni 3 ore. Queste quote sono state scaricate quasi tutte dopo le partite: contano meno di quelle nuove. La resa fra due valori ha un margine del 90%.</p></section>` : ""}</div></div></div>`;
}

const variazione = (g) => {
  const d = g.prima ? g.prima - g.pos : null;
  return d == null ? '<span class="var">nuovo</span>' : d === 0 ? '<span class="var" aria-label="stabile">=</span>' : `<span class="var ${d > 0 ? "su" : ""}" aria-label="${d > 0 ? "salito" : "sceso"} di ${Math.abs(d)}">${d > 0 ? "▲" : "▼"} ${Math.abs(d)}</span>`;
};

function senzaClassifica() {
  if (s.erroreClassifica?.status === 404) return '<p>La calcola la VM, che va aggiornata. Collegati e lancia:</p><pre>cd ~/pingpong && bash deploy/aggiorna.sh</pre><p>Compare qui da sola entro pochi minuti.</p>';
  return s.erroreClassifica ? `<p class="avviso">${esc(spiega(s.erroreClassifica))}</p>` : "<p>Carico la classifica…</p>";
}

function righeClassifica() {
  const c = s.classifica, nostra = s.quale === "nostra", vuota = `<tr><th scope="row" colspan="4">Nessun giocatore con questo nome.</th></tr>`;
  if (nostra) return giocatori(s.lega).filter((g) => C.corrisponde(g.nome, s.cerca)).map((g) => `<tr><td class="pos">${g.pos}</td><th scope="row"><a href="${versoGiocatore(g.nome)}">${esc(g.nome)}</a>${mondiale(g.ittf)}</th><td>${variazione(g)}</td><td>${C.migliaia(g.punti)}<span class="sotto">${g.vinte} su ${g.giocate}</span></td></tr>`).join("") || vuota;
  const nostri = new Map(Object.keys(LEGHE).flatMap((k) => giocatori(k).filter((g) => g.ittf).map((g) => [g.ittf.pos, { ...g, lega: k }])));
  return c.ittf.lista.filter(([, n]) => C.corrisponde(n, s.cerca)).map(([p, n, paese, punti]) => { const g = nostri.get(p); return `<tr${g ? ' class="nostro"' : ""}><td class="pos">${p}</td><th scope="row">${g ? `<a href="${versoGiocatore(g.nome)}">${esc(n)}</a><span class="mondo">${g.pos}° in ${LEGHE[g.lega]}</span>` : esc(n)}</th><td>${esc(paese)}</td><td>${C.migliaia(punti)}</td></tr>`; }).join("") || vuota;
}

function vistaClassifica() {
  const c = s.classifica;
  if (!c) return `<div class="pila">${alto("Classifica")}${senzaClassifica()}</div>`;
  if (!c.ittf) s.quale = "nostra";
  const nostra = s.quale === "nostra", miei = giocatori(s.lega), trovati = Object.keys(LEGHE).flatMap(giocatori).filter((g) => g.ittf).length;
  const scelta = (id, t) => `<button data-quale="${id}" aria-pressed="${(nostra ? s.lega : "ittf") === id}">${t}</button>`;
  if (nostra && !miei.length) return `<div class="pila">${alto("Classifica", LEGHE[s.lega])}<div class="ordina">${scelta(C.SETKA, LEGHE[C.SETKA])}${scelta(C.LIGA, LEGHE[C.LIGA])}</div><p>La classifica della Liga Pro la calcola la VM, che va aggiornata. Collegati e lancia:</p><pre>cd ~/pingpong && bash deploy/aggiorna.sh</pre></div>`;
  const spiega = nostra ? `Calcolata dai risultati raccolti fino alle ${quando(c.fino)}. Vincere contro un avversario forte vale di più, e contano anche i punti di ogni set. Ci sono i ${miei.length} giocatori con almeno 20 partite e una negli ultimi 30 giorni. La freccia dice i posti presi o persi in una settimana; sotto i punti ci sono le vittorie degli ultimi 30 giorni.`
    : `Classifica mondiale maschile della federazione internazionale, primi ${C.migliaia(c.ittf.lista.at(-1)[0])}, letta da <a href="${esc(c.ittf.fonte)}" target="_blank" rel="noopener">Table Tennis Reference</a>. È quella del ${c.ittf.uscita.split("-").reverse().join("/")}. ${trovati ? `Dei nostri giocatori ce ne sono ${trovati}, in evidenza` : "Nessuno dei nostri giocatori è in questa lista"}. Li abbino solo se nome e cognome sono identici: un omonimo resta possibile.`;
  return `<div class="pila">${alto("Classifica", nostra ? `${LEGHE[s.lega]}, calcolata da noi` : "Mondiale ITTF, ufficiale")}
<div class="filtri"><div class="ordina" role="group" aria-label="Quale classifica">${scelta(C.SETKA, LEGHE[C.SETKA])}${scelta(C.LIGA, LEGHE[C.LIGA])}${c.ittf ? scelta("ittf", "ITTF") : ""}</div><label for="cerca">Cerca<input id="cerca" type="search" autocomplete="off" value="${esc(s.cerca)}"></label></div>
<p class="muto">${spiega}</p>
<table class="graduatoria"><thead><tr><th scope="col" class="pos">Pos.</th><th scope="col">Giocatore</th><th scope="col">${nostra ? "Settimana" : "Paese"}</th><th scope="col">Punti</th></tr></thead><tbody id="graduatoria">${righeClassifica()}</tbody></table></div>`;
}

function vistaGiocatore(nome) {
  const c = s.classifica, torna = '<a class="indietro" href="#classifica">Vai alla classifica</a>';
  const lega = c && [s.lega, ...Object.keys(LEGHE)].find((k) => giocatori(k).some((x) => x.nome === nome)), g = lega && giocatori(lega).find((x) => x.nome === nome);
  if (!c) return `<div class="pila">${alto(esc(nome))}${senzaClassifica()}${torna}</div>`;
  if (!g) return `<div class="pila">${alto(esc(nome))}<p>Non è in classifica: servono almeno 20 partite e una negli ultimi 30 giorni.</p>${torna}</div>`;
  const posti = new Map(giocatori(lega).map((x) => [x.nome, x.pos])), prossima = s.doc ? C.giocabili(C.campionato(s.doc, lega), adesso()).find((x) => x.gioca === nome || x.contro === nome) : null;
  const dato = (n, v, nota) => `<div><dt>${n}</dt><dd><b class="largo">${v}</b>${nota}</dd></div>`;
  const gare = g.gare.map(([t, n, io, lui]) => `<tr><td>${quando(t)}</td><th scope="row">${posti.has(n) ? `<a href="${versoGiocatore(n)}">${esc(n)}</a>${posto(posti.get(n))}` : esc(n)}</th><td>${io}-${lui}</td><td>${esito(io > lui)}</td></tr>`).join("");
  return `<div class="pila">${alto(esc(nome), g.ittf ? `ITTF ${g.ittf.pos}° al mondo (${esc(g.ittf.paese)})` : LEGHE[lega])}
<dl class="dati">${dato("Posizione", `${g.pos}°`, `su ${giocatori(lega).length} ${variazione(g)}`)}${dato("Punti", C.migliaia(g.punti), `in ${C.migliaia(g.partite)} partite`)}${dato("Vinte in 30 giorni", g.giocate ? C.perc(g.vinte / g.giocate) : "–", `${g.vinte} su ${g.giocate}`)}</dl>
${prossima ? `<a class="prossima" href="#partita/${encodeURIComponent(chiave(prossima))}">${racchetta(30, prossima.gioca === nome ? "rosso" : "gomma")}<span><b>Gioca alle ${quando(prossima.inizio)}</b>contro ${esc(prossima.gioca === nome ? prossima.contro : prossima.gioca)}, ${C.perc(prossima.gioca === nome ? prossima.p : 1 - prossima.p)} previsto</span></a>` : ""}
<section class="pila stretta"><h2>Ultime partite</h2><table class="gare"><thead><tr><th scope="col">Quando</th><th scope="col">Avversario</th><th scope="col">Set</th><th scope="col">Esito</th></tr></thead><tbody>${gare}</tbody></table><p class="piccolo muto">Risultati fino alle ${quando(c.fino)}.</p></section>${torna}</div>`;
}

function vistaRaccolta() {
  const r = s.doc.raccolta, vecchio = adesso() - s.doc.quote_ts > C.VECCHIE, prob = r.problemi;
  const riga = (n, v) => `<tr><th scope="row">${n}</th><td>${v}</td></tr>`;
  const stato = vecchio ? statoVecchio() : prob.length ? `<div class="avviso"><strong>C'è un problema.</strong> ${prob.map(esc).join("; ")}.</div>` : `<div class="bene"><strong>Tutto regolare.</strong> Ultime quote lette alle ${quando(s.doc.quote_ts)}.</div>`;
  return `<div class="pila">${alto("Raccolta", "I dati che la VM sta raccogliendo")}${stato}<table><thead><tr><th scope="col">Dati</th><th scope="col">${quando(s.doc.generato)}</th></tr></thead><tbody>
${riga("Partite Setka Cup con quota", C.migliaia(r.partite.setka_cup ?? 0))}${riga("Partite Liga Pro con quota", C.migliaia(r.partite.liga_pro ?? 0))}${riga("Partite Setka femminile con quota", C.migliaia(r.partite.setka_cup_women ?? 0))}${riga("Risultati salvati", C.migliaia(r.risultati))}${riga("Risultati aggiornati", r.risultati_ts ? quando(r.risultati_ts) : "mai")}${riga(`Richieste del mese, su ${C.migliaia(r.limite)}`, C.migliaia(r.richieste))}${riga("Ultimo backup", r.backup_ts ? quando(r.backup_ts) : "nessuno")}</tbody></table>
<a class="indietro" href="#impostazioni">Impostazioni</a></div>`;
}

function vistaImpostazioni() {
  const c = Boolean(token());
  return `<div class="pila">${alto(c ? "Impostazioni" : "Collega l'app ai tuoi dati")}${s.errore ? `<p class="avviso">${esc(s.errore)}</p>` : ""}
<p>L'app legge i consigli dal repository privato pingpong_dati con un token GitHub e ci salva le tue scommesse. Il token resta solo in questo browser.</p>
<ol><li>Apri <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Nuovo token su GitHub</a>.</li><li>In «Repository access» scegli «Only select repositories» e poi solo pingpong_dati.</li><li>In «Permissions» aggiungi «Contents» e scegli «Read and write».</li><li>Crea il token, copialo e incollalo qui.</li></ol>
<label class="campo" for="token">Token<input id="token" type="password" autocomplete="off" spellcheck="false" placeholder="${c ? "Già inserito. Incolla qui per cambiarlo" : "github_pat_…"}"></label>
<button class="primario" data-salva>Salva e collega</button>${c ? '<button class="secondario" data-scollega>Scollega questo dispositivo</button>' : ""}</div>`;
}

const VOCI = { oggi: "Oggi", classifica: "Classifica", rendimento: "Rendimento", raccolta: "Raccolta" };

function disegna(sposta) {
  const [nome, arg] = location.hash.slice(1).split("/"), collegata = Boolean(token());
  const vista = !collegata ? "impostazioni" : ["partita", "giocatore", "impostazioni", ...Object.keys(VOCI)].includes(nome) ? nome : "oggi";
  $("nav").innerHTML = collegata ? Object.entries(VOCI).map(([k, t]) => `<a href="#${k}"${k === vista || (k === "oggi" && vista === "partita") || (k === "classifica" && vista === "giocatore") || (k === "raccolta" && vista === "impostazioni") ? ' aria-current="page"' : ""}>${t}</a>`).join("") : "";
  $("nav").hidden = !collegata;
  $("ora").textContent = collegata && s.doc ? quoteDelle() : "";
  const pos = Object.fromEntries([...document.querySelectorAll("[data-scorre]")].map((x) => [x.dataset.scorre, x.scrollTop])), aperto = document.querySelector("details[open]")?.dataset.aperto;
  // un indirizzo può portare a una partita dell'altro campionato
  const k = vista === "partita" && s.doc && Object.keys(LEGHE).find((l) => C.campionato(s.doc, l)?.consigli.some((c) => chiave(c) === decodeURIComponent(arg ?? "")));
  if (k) cambiaLega(k);
  document.body.className = vista;
  let html;
  if (vista === "impostazioni") html = vistaImpostazioni();
  else if (!s.doc) html = s.errore ? `<div class="pila"><p class="avviso">${esc(s.errore)}</p><a class="indietro" href="#impostazioni">Impostazioni</a></div>` : "<p>Carico i consigli…</p>";
  else {
    html = { oggi: vistaOggi, rendimento: vistaRendimento, raccolta: vistaRaccolta, classifica: vistaClassifica, giocatore: () => vistaGiocatore(decodeURIComponent(arg ?? "")), partita: () => vistaPartita(decodeURIComponent(arg ?? "")) }[vista]();
    if (s.errore) html = `<p class="avviso errore">${esc(s.errore)} <a href="#impostazioni">Impostazioni</a></p>${html}`;
  }
  $("vista").innerHTML = html;
  for (const x of document.querySelectorAll("[data-scorre]")) x.scrollTop = pos[x.dataset.scorre] ?? 0;
  for (const x of document.querySelectorAll("[data-aperto]")) x.open = x.dataset.aperto === aperto;
  if (sposta) { scrollTo(0, 0); $("vista").focus({ preventScroll: true }); }
}

// La classifica pesa: si legge solo quando la si guarda.
const guardaClassifica = () => /^#(classifica|giocatore)/.test(location.hash);
async function aggiornaClassifica() {
  const t = token();
  if (!t || !guardaClassifica()) return;
  try {
    const c = await leggiClassifica(t);
    if (token() !== t) return;
    s.erroreClassifica = null;
    if (c === s.classifica) return;
    s.classifica = c; memoria.set("classifica", c);
  } catch (e) { s.erroreClassifica = e; }
  if (guardaClassifica()) ridisegna();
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

const segnata = (k) => s.registro.find((x) => !x.tolta && chiave(x) === k);

// Mette nel registro la bolletta scelta; false se quota o puntata vanno corrette. In BankBet la puntata serve sempre.
function segna(g, conSoldi = false) {
  const id = idBolletta(g), q = $("q"), campo = $("puntata"), quota = C.leggiQuota(q.value), puntata = campo ? C.leggiEuro(campo.value) : null;
  const errato = !quota ? q : campo && !puntata && (conSoldi || campo.value.trim()) ? campo : null;
  if (errato) { if (errato === campo) campo.placeholder = "scrivila"; errato.setAttribute("aria-invalid", "true"); errato.focus(); return false; }
  if (campo) { s.puntata = puntata; memoria.set("puntata", puntata); }
  salvaRegistro([...s.registro.filter((x) => chiave(x) !== `${id}-b`), { id, lega: s.lega, lato: "b", inizio: g.at(-1).inizio, gioca: g.map((c) => cognome(c.gioca)).join(" + "), p: C.bolletta(g).p, quota, puntata,
    gambe: g.map((c) => ({ id: c.id, lato: c.lato, inizio: c.inizio, gioca: c.gioca, contro: c.contro, p: c.p, quota: c.quota, vinta: null })), vinta: null, mod: Date.now() }]);
  sincronizzaRegistro().then(ridisegna);
  return true;
}

// Apre BankBet con la scommessa già compilata, come fa Pronos: là si controlla e si salva.
function invia(k) {
  const g = segnata(k);
  if (!g) return;
  open(C.linkBankbet(g), "_blank", "noopener");
  salvaRegistro(s.registro.map((x) => (x === g ? { ...g, inviata: true, mod: Date.now() } : x)));
  sincronizzaRegistro().then(ridisegna);
}

function togli(k) {
  salvaRegistro(s.registro.map((g) => (chiave(g) === k ? { ...g, tolta: true, mod: Date.now() } : g)));
  sincronizzaRegistro().then(ridisegna);
}

// chi sta scrivendo una quota o il token non perde il campo sotto le dita
function ridisegna() { if (!document.activeElement?.matches("input:not([type=checkbox])")) disegna(); }

async function aggiorna() {
  const t = token();
  if (!t) return;
  try {
    const doc = await leggi(t);
    if (token() !== t) return;
    if (doc.v !== 1 && doc.v !== 2) throw new SyntaxError();
    s.doc = doc; s.errore = null;
    memoria.set("dati", doc);
    salvaRegistro(C.chiudi(s.registro, { ...doc.esiti, ...doc[C.LIGA]?.esiti }));
  } catch (e) { s.errore = spiega(e); }
  aggiornaClassifica();
  if (s.errore === null) await sincronizzaRegistro();
  ridisegna();
}

function cambiaGamba(k) {
  const g = gambe(C.giocabili(dati(), adesso())).map(chiave);
  s.gambe = g.includes(k) ? g.filter((x) => x !== k) : [...g, k];
}

function scegli(k) {
  s.scelto = k; disegna();
  document.querySelector(`[data-apri="${CSS.escape(k)}"]`)?.focus();
}

document.addEventListener("click", (e) => {
  const el = (sel) => e.target.closest(sel);
  let b;
  if ((b = el("[data-lega]"))) { const k = b.dataset.lega; cambiaLega(k); disegna(); document.querySelector(`[data-lega="${k}"]`)?.focus(); }
  else if ((b = el("[data-quale]"))) { const q = b.dataset.quale; s.quale = q === "ittf" ? q : "nostra"; if (q !== "ittf") cambiaLega(q); disegna(); document.querySelector(`[data-quale="${q}"]`)?.focus(); }
  else if ((b = el("[data-ordine]"))) { s.ordine = b.dataset.ordine; memoria.set("ordine", s.ordine); disegna(); document.querySelector(`[data-ordine="${s.ordine}"]`)?.focus(); }
  else if ((b = el("[data-quante]"))) { const n = Number(b.dataset.quante); s.gambe = !s.gambe && s.quante === n ? [] : null; s.quante = n; memoria.set("quante", s.quante); disegna(); document.querySelector(`[data-quante="${s.quante}"]`)?.focus();
  } else if ((b = el("[data-gamba]"))) { const k = b.dataset.gamba, tipo = b.tagName; cambiaGamba(k); disegna(); document.querySelector(`${tipo}[data-gamba="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  } else if (el(".b")) return;      // il bordo attorno alla casella non apre la partita
  else if ((b = el("[data-riga]")) && larga.matches) { e.preventDefault(); scegli(b.dataset.riga);
  } else if (b && !el("a")) { location.hash = `#partita/${encodeURIComponent(b.dataset.riga)}`;
  } else if ((b = el("[data-segna]"))) {
    const g = gambe(C.giocabili(dati(), adesso())), k = `${idBolletta(g)}-b`;
    if (!g.length) return disegna();
    if (segnata(k)) togli(k); else if (!segna(g)) return;
    disegna(); document.querySelector("[data-segna]")?.focus({ preventScroll: true });
  } else if (el("[data-invia]")) {
    const g = gambe(C.giocabili(dati(), adesso())), k = `${idBolletta(g)}-b`;
    if (!g.length) return disegna();
    if (!segnata(k) && !segna(g, true)) return;
    invia(k); disegna(); document.querySelector("[data-invia]")?.focus({ preventScroll: true });
  } else if ((b = el("[data-rinvia]"))) { const k = b.dataset.rinvia; invia(k); disegna(); document.querySelector(`[data-rinvia="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  } else if ((b = el("[data-togli]"))) { togli(b.dataset.togli); disegna();
  } else if (el("[data-salva]")) {
    const t = $("token").value.trim();
    if (!t) return $("token").focus();
    memoria.set("token", t); dimentica(); s.doc = null; s.errore = null; location.hash = "#oggi"; disegna(true); aggiorna();
  } else if (el("[data-scollega]")) {
    // le scommesse non ancora salvate online non si buttano
    const salvate = !s.erroreRegistro && !s.errore;
    for (const k of ["token", "dati", "classifica", ...(salvate ? ["registro"] : [])]) try { localStorage.removeItem(`pingpong-${k}`); } catch { /* niente da togliere */ }
    dimentica(); s.doc = null; s.classifica = null; s.errore = null; if (salvate) s.registro = []; disegna(true);
  }
});
document.addEventListener("input", (e) => { if (e.target.id === "cerca") { s.cerca = e.target.value.trim(); $("graduatoria").innerHTML = righeClassifica(); } if (e.target.id === "q") s.quotaMia = { id: e.target.dataset.quota, v: C.leggiQuota(e.target.value) }; });
// Nella lista del computer le frecce passano da una partita all'altra.
document.addEventListener("keydown", (e) => {
  const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key], riga = e.target.closest?.("tr[data-riga]");
  if (!passo || !riga || !larga.matches) return;
  e.preventDefault();
  const vicina = passo > 0 ? riga.nextElementSibling : riga.previousElementSibling;
  if (vicina) scegli(vicina.dataset.riga);
});
addEventListener("hashchange", () => { disegna(true); aggiornaClassifica(); });
larga.addEventListener("change", () => disegna());
document.addEventListener("visibilitychange", () => { if (!document.hidden) aggiorna(); });
setInterval(() => { if (!document.hidden) aggiorna(); }, 120000);
$("marca").insertAdjacentHTML("afterbegin", racchetta(22, "nero"));
disegna(); aggiorna();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
