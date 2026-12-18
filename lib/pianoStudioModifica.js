// Le modifiche a mano del piano di studio scritto a mano (`studyPlan.manuali`), fatte trascinando le voci nel calendario
// (Università → Piano di studio) e i loro orari nella giornata ("La tua giornata"). Funzioni pure, provate in
// tests/pianoStudioModifica.test.mjs.
//
// Ogni modifica è un'OPERAZIONE descritta da un oggetto ({ tipo: "sposta", ... }), non un piano già riscritto: le schermate
// tengono la lista delle operazioni come bozza e, al "Salva", la rifanno sul piano appena riletto dal server, così una spunta
// data intanto da un altro dispositivo non si perde.
//
// Una voce scritta si riconosce da tre cose: il giorno in cui è scritta (`da`), la materia e il testo. Il giorno scritto non è
// sempre quello in cui la voce si vede: una voce saltata compare più avanti con `origine` = il giorno scritto.
import { chiaveAltro, pianoDaUniversita } from "./pianoStudio.js";

const KEY = /^\d{4}-\d{2}-\d{2}$/;
const ORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FASCE = new Set(["mattina", "pomeriggio"]);
const genereDi = (testo) => (/^esercizi/i.test(String(testo || "")) ? "esercizi" : "lezioni");

// Il giorno in cui una voce mostrata è scritta (quello a cui si riferiscono "fatti", spostamenti e orari).
export const giornoScritto = (v, k) => v.origine || k;

// Dove sta, in `manuali[da]`, la voce con quella materia e quel testo (-1 se non c'è più).
function indiceScritta(plan, { da, materia, testo }) {
  const lista = Array.isArray(plan?.manuali?.[da]) ? plan.manuali[da] : [];
  return lista.findIndex((it) => it?.materia === materia && it?.testo === testo);
}

// L'ultimo intervallo di numeri nel testo ("File 08 (36–68)" → 36 e 68), con quello che c'è prima e dopo; null se manca.
export function intervalloDelTesto(testo) {
  const t = String(testo || "");
  const tutti = [...t.matchAll(/(\d+)\s*[–-]\s*(\d+)/g)];
  const m = tutti[tutti.length - 1];
  if (!m) return null;
  const s = Number(m[1]), e = Number(m[2]);
  if (!(e > s)) return null;
  return { s, e, prima: t.slice(0, m.index), dopo: t.slice(m.index + m[0].length) };
}

const scriviIntervallo = (r, s, e) => `${r.prima}${s === e ? s : `${s}–${e}`}${r.dopo}`;

// Il testo delle due parti di un "fatto a metà": fino a `fino` (fatta) e da `fino + 1` in poi (ancora da fare).
export function partiDelTesto(testo, fino) {
  const r = intervalloDelTesto(testo);
  const f = Math.floor(Number(fino));
  if (!r || !(f >= r.s && f < r.e)) return null;
  return { fatta: scriviIntervallo(r, r.s, f), resto: scriviIntervallo(r, f + 1, r.e) };
}

// Un elenco di numeri alla fine del testo ("Sett. 9, 10 e 11" → [9, 10, 11]), con quello che c'è prima; null se non c'è o se è
// un numero solo.
export function elencoDelTesto(testo) {
  const t = String(testo || "");
  const m = t.match(/(\d+(?:\s*,\s*\d+)*(?:\s+e\s+\d+))\s*$/);
  if (!m) return null;
  const numeri = m[1].split(/\s*,\s*|\s+e\s+/).map(Number);
  return numeri.length >= 2 ? { prima: t.slice(0, m.index), numeri } : null;
}
const scriviElenco = (prima, n) => `${prima}${n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`}`;

// Le due parti di un elenco fatto a metà: i numeri fatti e quelli che restano (nell'ordine del testo); null se la scelta non va
// (nessuno o tutti: tutti fatti vuol dire la spunta normale).
export function partiDellElenco(testo, fatte = []) {
  const r = elencoDelTesto(testo);
  if (!r) return null;
  const si = new Set(fatte.map(Number));
  const f = r.numeri.filter((n) => si.has(n)), resto = r.numeri.filter((n) => !si.has(n));
  if (!f.length || !resto.length) return null;
  return { fatta: scriviElenco(r.prima, f), resto: scriviElenco(r.prima, resto) };
}

// Si può lasciare questa voce in quel giorno? true, oppure il motivo (due parole, mostrate sulla zona di rilascio).
// ctx: { oggi, da (primo giorno del piano), fine (ultimo), esami: { materia: giorno }, liberi: [giorni] }
export function puoSpostare(voce, a, ctx = {}) {
  if (!KEY.test(a || "")) return "Fuori dal piano";
  if (ctx.oggi && a < ctx.oggi) return "Giorno passato";
  if ((ctx.da && a < ctx.da) || (ctx.fine && a > ctx.fine)) return "Fuori dal piano";
  if ((ctx.liberi || []).includes(a)) return "Giorno libero";
  const esame = ctx.esami?.[voce.materia];
  if (esame && a >= esame) return "Dopo l'esame";
  return true;
}

// In che giorno (e fascia) si VEDE adesso la voce scritta in `da`: { visto, vistoFascia }, o null se non si può sapere.
function doveSiVede(plan, { da, materia, testo }, { oggi, esami } = {}) {
  if (!oggi || !plan.da || !plan.a) return null;
  const calcolato = pianoDaUniversita(plan, [], oggi, esami || {});
  for (const [k, lista] of Object.entries(calcolato?.giorni || {})) {
    if (k < oggi) continue;
    const v = lista.find((x) => x.materia === materia && x.testo === testo && giornoScritto(x, k) === da);
    if (v) return { visto: k, vistoFascia: v.fascia || null };
  }
  return null;
}

// Applica UNA operazione al piano: { plan } oppure { errore }.
//  - sposta: { da, materia, testo, a, fascia } → la voce lascia `da` e va in `a`, FISSATA lì (non scorre più con le altre)
//  - togli:  { da, materia, testo }           → la voce sparisce dal calendario
//  - testo:  { da, materia, testo, nuovo }    → cambia il testo (se era fatta, resta fatta)
//  - meta:   { da, materia, testo, fino }     → "fatto a metà": la parte fino a `fino` è fatta, il resto resta da fare
export function applicaOperazione(plan, op, ctx = {}) {
  if (op.tipo === "incolla") return importaPiano(plan, op, ctx);
  if (plan && !plan.manuali && op.tipo === "aggiungi" && op.daIncolla) plan = { ...plan, manuali: {} };
  if (!plan?.manuali) return { errore: "Il piano non è scritto a mano." };
  if (op.tipo === "scambia") return scambiaGiorni(plan, op, ctx);
  if (op.tipo === "spostaGiorno") return spostaGiorno(plan, op, ctx);
  if (op.tipo === "aggiungi") return aggiungiVoce(plan, op, ctx);
  const i = indiceScritta(plan, op);
  if (i < 0) return { errore: `${op.materia} ${op.testo}: non c'è più nel giorno in cui era scritta.` };
  const manuali = { ...plan.manuali };
  const lista = [...manuali[op.da]];
  const voce = lista[i];
  const fatti = { unita: { ...(plan.fatti?.unita || {}) }, altro: [...(plan.fatti?.altro || [])] };
  const chiave = (testo, giorno) => chiaveAltro({ tipo: "manuale", materia: op.materia, testo, manuale: true }, giorno);

  if (op.tipo === "sposta") {
    const ok = puoSpostare(voce, op.a, ctx);
    if (ok !== true) return { errore: ok };
    if (fatti.altro.includes(chiave(op.testo, op.da))) return { errore: "Una voce già fatta non si sposta." };
    const fascia = FASCE.has(op.fascia) ? op.fascia : voce.fascia;
    // la prima volta che la trascini si segna dove la vedevi, così si muove solo lei (una già fissata tiene il suo)
    const postoSpostato = voce.fisso ? null : doveSiVede(plan, op, ctx);
    lista.splice(i, 1);
    manuali[op.da] = lista;
    const qui = op.a === op.da ? lista : [...(manuali[op.a] || [])];
    qui.push({ ...voce, ...(fascia ? { fascia } : {}), fisso: true, ...(postoSpostato ? { postoSpostato: { ...postoSpostato, da: op.da, daFascia: voce.fascia || null } } : {}) });
    manuali[op.a] = qui;
    return { plan: { ...plan, manuali, tracce: conTraccia(plan.tracce, op, ctx) } };
  }
  if (op.tipo === "fila") {
    // "Rimettila in fila": la voce non è più fissata, torna a scorrere con le altre della sua materia
    const { fisso, postoSpostato, ...libera } = voce;   // eslint-disable-line no-unused-vars
    lista[i] = libera;
    manuali[op.da] = lista;
    return { plan: { ...plan, manuali } };
  }
  if (op.tipo === "togli") {
    const eraFatta = fatti.altro.includes(chiave(op.testo, op.da));
    const posto = voce.postoSpostato
      ? { ...voce.postoSpostato }
      : (!eraFatta && !voce.fisso ? (() => {
        const visto = doveSiVede(plan, op, ctx);
        return visto ? { ...visto, da: op.da, daFascia: voce.fascia || null } : null;
      })() : null);
    lista.splice(i, 1);
    manuali[op.da] = lista;
    fatti.altro = fatti.altro.filter((x) => x !== chiave(op.testo, op.da));
    const postiTolti = posto
      ? [...(plan.postiTolti || []), { materia: op.materia, genere: genereDi(op.testo), ...posto }]
      : plan.postiTolti;
    const tracce = plan.tracce
      ? Object.fromEntries(Object.entries(plan.tracce).map(([k, l]) => [k, l.filter((x) => !(x.materia === op.materia && x.testo === op.testo && x.a === op.da))]).filter(([, l]) => l.length))
      : plan.tracce;
    return { plan: { ...plan, manuali, fatti, ...(postiTolti ? { postiTolti } : {}), ...(tracce ? { tracce } : {}) } };
  }
  if (op.tipo === "nota") {
    const nota = String(op.nota || "").replace(/\s+/g, " ").trim().slice(0, 120);
    const { nota: _vecchia, ...senzaNota } = voce;   // eslint-disable-line no-unused-vars
    lista[i] = nota ? { ...senzaNota, nota } : senzaNota;
    manuali[op.da] = lista;
    return { plan: { ...plan, manuali } };
  }
  if (op.tipo === "testo") {
    const nuovo = String(op.nuovo || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!nuovo) return { errore: "Il testo non può essere vuoto." };
    if (indiceScritta(plan, { ...op, testo: nuovo }) >= 0 && nuovo !== op.testo) return { errore: "C'è già una voce uguale quel giorno." };
    lista[i] = { ...voce, testo: nuovo };
    manuali[op.da] = lista;
    const vecchia = chiave(op.testo, op.da);
    fatti.altro = fatti.altro.map((x) => (x === vecchia ? chiave(nuovo, op.da) : x));
    // anche la traccia sul giorno saltato segue il nuovo testo
    const tracce = mappaTracce(plan.tracce, (x) => (x.materia === op.materia && x.testo === op.testo && x.a === op.da ? { ...x, testo: nuovo } : x));
    return { plan: { ...plan, manuali, fatti, tracce } };
  }
  if (op.tipo === "meta") {
    // un intervallo ("pp. 10–30", con `fino`) o un elenco ("Sett. 9, 10 e 11", con `numeri` fatti)
    const parti = Array.isArray(op.numeri) ? partiDellElenco(op.testo, op.numeri) : partiDelTesto(op.testo, op.fino);
    if (!parti) return { errore: Array.isArray(op.numeri) ? "Scegli almeno una parte fatta, non tutte (tutte = basta la spunta)." : "Scegli un punto dentro l'intervallo (l'ultimo vuol dire tutto fatto: basta la spunta)." };
    // la parte fatta resta dov'era (con la spunta), il resto subito dopo: scorre con le altre voci finché non la fai
    lista.splice(i, 1, { ...voce, testo: parti.fatta }, { ...voce, testo: parti.resto });
    manuali[op.da] = lista;
    const k = chiave(parti.fatta, op.da);
    if (!fatti.altro.includes(k)) fatti.altro.push(k);
    return { plan: { ...plan, manuali, fatti } };
  }
  return { errore: "Modifica sconosciuta." };
}

// La traccia lasciata da uno spostamento: se la voce era scritta in un giorno già passato (cioè era saltata), quel giorno ricorda
// "spostata da te → gio 26" invece di restare vuoto. Se la voce viene spostata di nuovo, la traccia segue il nuovo giorno.
// studyPlan.tracce = { giornoSaltato: [{ materia, testo, a }] }
function mappaTracce(tracce, f) {
  const out = {};
  for (const [k, lista] of Object.entries(tracce || {})) out[k] = lista.map(f);
  return out;
}
function conTraccia(tracce, op, ctx) {
  let segue = false;
  const out = mappaTracce(tracce, (x) => {
    if (x.materia === op.materia && x.testo === op.testo && x.a === op.da) { segue = true; return { ...x, a: op.a }; }
    return x;
  });
  if (!segue && ctx.oggi && op.da < ctx.oggi && op.a !== op.da) out[op.da] = [...(out[op.da] || []), { materia: op.materia, testo: op.testo, a: op.a }];
  return out;
}

// Una voce nuova scritta in un giorno (dal "+" del calendario o da un piano incollato). La materia deve essere una del piano
// (si accetta anche il nome senza numeri: "Analisi" → "Analisi1"); il giorno deve poterla accogliere (non passato, nel piano,
// non libero, prima del suo esame).
export function materiaDelPiano(plan, nome) {
  const norm = x => String(x || "").toLowerCase().replace(/[\s._-]/g, "");
  const n = norm(nome);
  if (!n) return null;
  const materie = (plan?.materie || []).map(m => m.nome);
  const esatta = materie.find(m => norm(m) === n);
  if (esatta || /\d/.test(n)) return esatta || null;
  const candidate = materie.filter(m => norm(m).replace(/\d+$/, "") === n);
  return candidate.length === 1 ? candidate[0] : null;
}
function aggiungiVoce(plan, op, ctx) {
  const materia = materiaDelPiano(plan, op.materia);
  if (!materia) return { errore: `Materia non nel piano: ${op.materia || "(vuota)"}.` };
  const testo = String(op.testo || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!testo) return { errore: "Scrivi cosa studiare." };
  const ok = puoSpostare({ materia }, op.a, ctx);
  if (ok !== true) return { errore: `${materia} ${testo}: ${ok.toLowerCase()}` };
  const lista = [...(plan.manuali[op.a] || [])];
  if (lista.some((v) => v.materia === materia && v.testo === testo)) return { errore: `${materia} ${testo}: c'è già quel giorno.` };
  lista.push({ materia, testo, ...(FASCE.has(op.fascia) ? { fascia: op.fascia } : {}) });
  return { plan: { ...plan, manuali: { ...plan.manuali, [op.a]: lista } } };
}

// Le voci ancora da fare che l'utente VEDE nel giorno `k` (con il loro giorno scritto `da`).
function vociVisibiliDelGiorno(plan, k, ctx) {
  if (ctx.oggi && plan.da && plan.a) {
    const calcolato = pianoDaUniversita(plan, [], ctx.oggi, ctx.esami || {});
    const lista = calcolato?.giorni?.[k] || [];
    return lista
      .filter((v) => v.tipo === "manuale" && v.stato === "da fare")
      .map((v) => ({ da: giornoScritto(v, k), materia: v.materia, testo: v.testo, visto: k, vistoFascia: v.fascia || null }));
  }
  const fatti = new Set(plan.fatti?.altro || []);
  return (plan.manuali?.[k] || [])
    .filter((v) => !fatti.has(chiaveAltro({ tipo: "manuale", materia: v.materia, testo: v.testo, manuale: true }, k)))
    .map((v) => ({ da: k, materia: v.materia, testo: v.testo, visto: k, vistoFascia: v.fascia || null }));
}

// Preleva le voci `refs` dai loro giorni scritti e le prepara fissate sul giorno di destinazione, ricordando dove si vedevano
// (così le altre voci del piano restano ferme dov'erano).
function estraiPerSpostamento(manuali, refs) {
  const prese = [];
  for (const r of refs) {
    const lista = [...(manuali[r.da] || [])];
    const idx = lista.findIndex((it) => it?.materia === r.materia && it?.testo === r.testo);
    if (idx < 0) return { errore: `${r.materia} ${r.testo}: non c'è più nel giorno in cui era scritta.` };
    const [voce] = lista.splice(idx, 1);
    manuali[r.da] = lista;
    const postoSpostato = voce.fisso ? null : { visto: r.visto, vistoFascia: r.vistoFascia || null, da: r.da, daFascia: voce.fascia || null };
    prese.push({
      ref: r,
      voce: { ...voce, fisso: true, ...(postoSpostato ? { postoSpostato } : {}) },
    });
  }
  return { prese };
}

// Scambia due giorni: le voci ancora da fare VISIBILI in `a` vanno in `b` e viceversa (fissate lì, con postoSpostato così le altre
// voci del calendario non si muovono); quelle già fatte restano dove sono. Ogni voce deve poter stare nel giorno nuovo.
function scambiaGiorni(plan, op, ctx) {
  if (op.a === op.b) return { errore: "È lo stesso giorno." };
  for (const k of [op.a, op.b]) {
    const ok = puoSpostare({ materia: "" }, k, ctx);
    if (ok !== true) return { errore: ok };
  }
  const daA = vociVisibiliDelGiorno(plan, op.a, ctx);
  const daB = vociVisibiliDelGiorno(plan, op.b, ctx);
  if (!daA.length && !daB.length) return { errore: "Nessuno dei due giorni ha voci da fare." };
  for (const [v, dove] of [...daA.map((v) => [v, op.b]), ...daB.map((v) => [v, op.a])]) {
    const ok = puoSpostare(v, dove, ctx);
    if (ok !== true) return { errore: `${v.materia} ${v.testo}: ${ok.toLowerCase()}` };
  }
  const manuali = { ...plan.manuali };
  const extA = estraiPerSpostamento(manuali, daA);
  if (extA.errore) return extA;
  const extB = estraiPerSpostamento(manuali, daB);
  if (extB.errore) return extB;
  manuali[op.a] = [...(manuali[op.a] || []), ...extB.prese.map((x) => x.voce)];
  manuali[op.b] = [...(manuali[op.b] || []), ...extA.prese.map((x) => x.voce)];
  let tracce = plan.tracce;
  for (const { ref } of extA.prese) tracce = conTraccia(tracce, { da: ref.da, materia: ref.materia, testo: ref.testo, a: op.b }, ctx);
  for (const { ref } of extB.prese) tracce = conTraccia(tracce, { da: ref.da, materia: ref.materia, testo: ref.testo, a: op.a }, ctx);
  return { plan: { ...plan, manuali, ...(tracce ? { tracce } : {}) } };
}

// Sposta un intero giorno: tutte le voci ancora da fare visibili in `da` passano in `a` (fissate lì, senza spostare le altre voci
// del calendario); le voci già fatte di `da` restano in `da`, quelle già presenti in `a` restano in `a`.
function spostaGiorno(plan, op, ctx) {
  if (op.da === op.a) return { errore: "È lo stesso giorno." };
  if (ctx.oggi && op.da < ctx.oggi) return { errore: "Giorno passato" };
  const okDest = puoSpostare({ materia: "" }, op.a, ctx);
  if (okDest !== true) return { errore: okDest };
  const daSpostare = vociVisibiliDelGiorno(plan, op.da, ctx);
  if (!daSpostare.length) return { errore: "Quel giorno non ha voci da fare da spostare." };
  for (const v of daSpostare) {
    const ok = puoSpostare(v, op.a, ctx);
    if (ok !== true) return { errore: `${v.materia} ${v.testo}: ${ok.toLowerCase()}` };
  }
  const manuali = { ...plan.manuali };
  const ext = estraiPerSpostamento(manuali, daSpostare);
  if (ext.errore) return ext;
  const dest = [...(manuali[op.a] || [])];
  for (const { voce } of ext.prese) {
    if (dest.some((d) => d.materia === voce.materia && d.testo === voce.testo)) {
      return { errore: `${voce.materia} ${voce.testo}: c'è già in quel giorno.` };
    }
    dest.push(voce);
  }
  manuali[op.a] = dest;
  let tracce = plan.tracce;
  for (const { ref } of ext.prese) tracce = conTraccia(tracce, { da: ref.da, materia: ref.materia, testo: ref.testo, a: op.a }, ctx);
  return { plan: { ...plan, manuali, ...(tracce ? { tracce } : {}) } };
}

// Le tracce sui giorni saltati non servono per sempre: si tengono quelle degli ultimi `giorni` giorni (30), così il piano salvato
// non cresce all'infinito (si chiama a ogni salvataggio). Anche i postiTolti del tutto passati si puliscono.
export function potaTracce(plan, oggi, giorni = 30) {
  if (!plan || !oggi) return plan;
  let out = plan;
  if (plan.tracce) {
    const limite = new Date(Date.parse(`${oggi}T12:00:00Z`) - giorni * 86400000).toISOString().slice(0, 10);
    const tracce = Object.fromEntries(Object.entries(plan.tracce).filter(([k, lista]) => k >= limite && lista?.length));
    out = { ...out, tracce };
  }
  if (Array.isArray(plan.postiTolti)) {
    const postiTolti = plan.postiTolti.filter((x) => x && (x.visto >= oggi || x.da >= oggi));
    out = { ...out, postiTolti };
  }
  return out;
}

// Tutte le operazioni in fila: { plan } oppure { errore } alla prima che non riesce.
export function applicaOperazioni(plan, ops = [], ctx = {}) {
  let p = plan;
  for (const op of ops) {
    const r = applicaOperazione(p, op, ctx);
    if (r.errore) return r;
    p = r.plan;
  }
  return { plan: p };
}

// Una riga per la barra "Modifiche non salvate".
export function descriviOperazione(op) {
  if (op.tipo === "incolla") return (op.modo === "tutto" ? "Sostituisci tutto" : op.modo === "giorni" ? "Sostituisci i giorni indicati" : "Aggiungi") + " · " + op.voci.length + (op.voci.length === 1 ? " voce" : " voci");
  const nome = `${op.materia} ${op.testo}`;
  const giorno = (k) => new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  if (op.tipo === "sposta") return `${nome} → ${giorno(op.a)}${op.fascia ? `, ${op.fascia}` : ""}`;
  if (op.tipo === "togli") return `${nome}: tolta`;
  if (op.tipo === "testo") return `${nome} → «${op.nuovo}»`;
  if (op.tipo === "meta") return Array.isArray(op.numeri) ? `${nome}: fatte ${op.numeri.join(", ")}` : `${nome}: fatta fino a ${op.fino}`;
  if (op.tipo === "fila") return `${nome}: rimessa in fila`;
  if (op.tipo === "aggiungi") return `Nuova: ${nome} → ${giorno(op.a)}${op.fascia ? `, ${op.fascia}` : ""}`;
  if (op.tipo === "scambia") return `Scambio: ${giorno(op.a)} ↔ ${giorno(op.b)}`;
  if (op.tipo === "spostaGiorno") return `Sposta giornata: ${giorno(op.da)} → ${giorno(op.a)}`;
  if (op.tipo === "nota") return op.nota?.trim() ? `${nome}: nota «${op.nota.trim()}»` : `${nome}: nota tolta`;
  return nome;
}

// ---- orari dello studio nella giornata ("La tua giornata"): studyPlan.orari = { giorno: { chiave: "HH:MM" } }

// La chiave di una voce mostrata nel giorno `k`: la stessa dei "fatti", che non cambia quando la voce scorre.
export const chiaveOrario = (v, k) => chiaveAltro(v, giornoScritto(v, k));

// L'orario scelto per quella voce in quel giorno, o null.
export function orarioDi(plan, giorno, chiave) {
  const h = plan?.orari?.[giorno]?.[chiave];
  return ORA.test(h || "") ? h : null;
}

// Il piano con l'orario di una voce messo (hhmm) o tolto (null). Tiene solo l'ultima settimana: gli orari vecchi non servono e
// il campo crescerebbe per sempre.
export function conOrario(plan, giorno, chiave, hhmm) {
  if (!KEY.test(giorno || "")) return plan;
  const limite = new Date(Date.parse(`${giorno}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  const orari = Object.fromEntries(Object.entries(plan?.orari || {}).filter(([k]) => k >= limite));
  const delGiorno = { ...(orari[giorno] || {}) };
  if (ORA.test(hhmm || "")) delGiorno[chiave] = hhmm;
  else delete delGiorno[chiave];
  if (Object.keys(delGiorno).length) orari[giorno] = delGiorno;
  else delete orari[giorno];
  return { ...plan, orari };
}

// Lo storico sta accanto al piano, mai al suo interno. La copia è quella riletta prima della scrittura.
// Il server può riordinare le chiavi JSON, quindi l'ordine conta solo per gli elenchi.
export const firma = (p) => JSON.stringify(p ?? null, (_, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);

export function proteggiPiano(fresca, nuova, atteso, istante) {
  const prima = fresca.studyPlan;
  if (firma(prima) !== firma(atteso)) {
    throw Object.assign(new Error("Il piano è cambiato. Ricarica la pagina prima di riprovare."), { perUtente: true });
  }
  if (!prima || firma({ ...prima, fatti: null }) === firma({ ...nuova.studyPlan, fatti: null })) return nuova;
  const copie = Array.isArray(fresca.storicoPiano) ? fresca.storicoPiano : [];
  return { ...nuova, storicoPiano: [{ istante, piano: prima }, ...copie].slice(0, 5) };
}

// Un solo passaggio per anteprima, bozza e salvataggio. Nessun risultato parziale.
export function importaPiano(plan, { modo, voci, base }, ctx) {
  if (!plan || !["aggiungi", "giorni", "tutto"].includes(modo) || !voci?.length)
    return { errore: "Inserisci almeno una voce." };
  const versione = firma(plan);
  if (base && versione !== base) return { errore: "Il piano è cambiato. Controlla di nuovo l’anteprima." };
  const tutto = modo === "tutto";
  const date = new Set(voci.map(v => v.a));
  const togli = k => tutto || (modo === "giorni" && date.has(k));
  const conserva = obj => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => !togli(k)));
  const manuali = { ...plan.manuali };
  const altro = new Set(plan.fatti?.altro || []);
  // Per aggiungere a un piano automatico preserviamo le attività visibili e le loro spunte.
  if (!Object.keys(manuali).length) {
    const calendario = pianoDaUniversita(plan, [], ctx.oggi, ctx.esami);
    for (const [k, lista] of Object.entries(calendario.giorni)) {
      for (const v of lista) {
        if (v.tipo === "lezione") continue;
        (manuali[k] ||= []).push({ materia: v.materia, testo: v.testo, nota: v.nota, fisso: true });
        if (v.stato === "fatto") altro.add(chiaveAltro({ ...v, tipo: "manuale", manuale: true }, k));
      }
    }
  }
  const rimosse = [];
  for (const [k, lista] of Object.entries(manuali)) {
    if (!togli(k)) continue;
    for (const v of lista) rimosse.push({ ...v, a: k });
    delete manuali[k];
  }
  const errori = voci.map(v => {
    const materia = materiaDelPiano(plan, v.materia);
    const testo = String(v.testo || "").trim();
    if (!materia || !testo) return "Materia o testo mancante";
    const ok = puoSpostare({ materia }, v.a, ctx);
    if (ok !== true) return ok;
    const lista = manuali[v.a] || [];
    if (lista.some(x => x.materia === materia && x.testo.trim() === testo)) return "Voce già presente";
    manuali[v.a] = [...lista, { materia, testo, fisso: true, ...(FASCE.has(v.fascia) ? { fascia: v.fascia } : {}) }];
    return null;
  });
  if (errori.some(Boolean)) return { errore: "Correggi le righe segnalate.", errori, rimosse };
  const fatti = tutto ? null : { ...plan.fatti, altro: [...altro].filter(x => !togli(x.split("|")[2])) };
  const nuovo = { ...plan, manuali, fatti };
  if (modo !== "aggiungi") {
    nuovo.orari = conserva(plan.orari);
    nuovo.tracce = Object.fromEntries(Object.entries(conserva(plan.tracce)).map(([k, lista]) => [k, lista.filter(x => !togli(x.a))]));
    nuovo.postiTolti = (plan.postiTolti || []).filter(x => !togli(x.da) && !togli(x.visto));
  }
  return { plan: nuovo, rimosse, op: { tipo: "incolla", daIncolla: true, modo, voci, base: versione } };
}
