// Il piano di studio: dato un periodo (es. dal 2 novembre a Natale), le materie con quante
// "unità" hanno da studiare (13 file di Fisica, 342 pagine di Analisi, 13 settimane di
// Algebra...) e in quali giorni della settimana ci si dedica a ciascuna, distribuisce le
// unità giorno per giorno, e negli ultimi giorni mette ripassi, simulazioni e il tema
// d'esame completo — come un calendario scritto a mano. Pura: nessuna rete, nessun orologio.
//
// materia: { nome, unita, etichetta ("File", "Lezione pp.", "Sett."), giorni: [0..6] (0 = lunedì),
//            nota? ("Esercizi e Matlab"), da? (prima unità, default 1) }

const DAY_MS = 86400000;
const toKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const toMs = (key) => Date.parse(`${key}T12:00:00Z`);
// 0 = lunedì … 6 = domenica
const weekday = (key) => (new Date(toMs(key)).getUTCDay() + 6) % 7;

export function dateRange(da, a) {
  const out = [];
  for (let t = toMs(da); t <= toMs(a); t += DAY_MS) out.push(toKey(t));
  return out;
}

// "File 5", "File 5 e 6", "Lezione pp. 113–124"
export function rangeLabel(etichetta, s, e) {
  if (s === e) return `${etichetta} ${s}`;
  if (e === s + 1 && !/pp\./i.test(etichetta)) return `${etichetta} ${s} e ${e}`;
  return `${etichetta} ${s}–${e}`;
}

// ---- le unità già fatte, come intervalli [[1,2],[5,5]] (restano piccoli anche con 342 pagine)
export function normRanges(r) {
  const sorted = (r || []).map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}
export const addRange = (r, s, e) => normRanges([...(r || []), [s, e]]);
export function removeRange(r, s, e) {
  const out = [];
  for (const [a, b] of normRanges(r)) {
    if (b < s || a > e) { out.push([a, b]); continue; }
    if (a < s) out.push([a, s - 1]);
    if (b > e) out.push([e + 1, b]);
  }
  return out;
}
export function covered(r, s, e) { return normRanges(r).some(([a, b]) => a <= s && b >= e); }
const unitsIn = (r, s, e) => { let n = 0; for (const [a, b] of normRanges(r)) n += Math.max(0, Math.min(b, e) - Math.max(a, s) + 1); return n; };
const runs = (list) => { const out = []; for (const u of list) { const l = out[out.length - 1]; if (l && u === l[1] + 1) l[1] = u; else out.push([u, u]); } return out; };
// Le voci scritte a mano (manuale) possono essere più d'una nello stesso giorno per la stessa materia: il testo le distingue.
export const chiaveAltro = (v, k) => `${v.tipo}|${v.materia}|${k}${v.manuale ? `|${v.testo}` : ""}`;

// `fatti`: { unita: { materia: [[1,2],...] }, altro: ["tema|Analisi|2026-12-20", ...] }; `oggi`: se c'è, i giorni
// passati restano com'erano (con "fatto" o "saltato") e tutto ciò che manca si ridistribuisce da oggi in poi.
// `manuali`: { "2026-11-14": [{ materia, testo }] } — un calendario scritto a mano: se c'è, i giorni mostrano esattamente
// queste voci (niente calcolo, niente ripassi automatici) e si segnano fatte come le altre.
// Se una materia non ha giorni a sufficienza prima del suo esame (voci che "non ci stanno" o ripassi tolti), si prendono IN PRESTITO
// i giorni di altre materie con l'esame più in là: uno alla volta, solo quanti servono, e solo se la materia che li presta ci sta
// ancora (nessuna voce persa o ripasso tolto in più di prima). Ogni prestito si prova rifacendo il piano; si accetta solo se
// migliora la materia in affanno senza peggiorare nessun'altra, e fra chi può prestare si parte da chi ha prestato meno.
// `importanza` di ogni materia (da 1 a 5, scelta dall'utente nel modulo "modifica", 3 se non detta): una materia presta giorni solo
// a una importante almeno quanto lei (e con l'esame dopo il suo); presta prima chi conta meno, e si aiuta prima chi conta di più.
// Solo nel calendario a mano. `concentrati`: [{ materia, fino, prestiti: [{ materia, giorni }] }].
export function pianoStudio(opts = {}) {
  const r = pianoStudioBase(opts);
  const esami = opts.esami || {};
  if (!r.aMano || !opts.oggi) return r;
  const persi = (x, m) => [...x.nonCiStanno, ...x.tagliati].filter((v) => v.materia === m).length;
  const peso = (m) => Math.min(5, Math.max(1, Math.round(Number((opts.materie || []).find((x) => x.nome === m)?.importanza) || 3)));
  const dopo = (m) => Object.keys(esami).filter((b) => b !== m && esami[b] > esami[m] && peso(b) <= peso(m));
  const corte = [...new Set([...r.nonCiStanno, ...r.tagliati].map((v) => v.materia))].filter((m) => esami[m] && dopo(m).length)
    .sort((x, y) => peso(y) - peso(x) || (esami[x] < esami[y] ? -1 : esami[x] > esami[y] ? 1 : 0));
  if (!corte.length) return r;
  const nomi = Object.keys(esami);
  let cessioni = [], best = r;
  const aiutabili = new Set(corte);
  for (let giro = 0; giro < 60; giro++) {
    const m = corte.find((x) => aiutabili.has(x) && persi(best, x) > 0);
    if (!m) break;
    const prestati = (b) => cessioni.filter((c) => c.da === b).reduce((n, c) => n + c.max, 0);
    let fatto = false;
    for (const b of dopo(m).sort((x, y) => peso(x) - peso(y) || prestati(x) - prestati(y))) {
      const prova = cessioni.some((c) => c.da === b && c.a === m)
        ? cessioni.map((c) => (c.da === b && c.a === m ? { ...c, max: c.max + 1 } : c))
        : [...cessioni, { da: b, a: m, fino: esami[m], max: 1 }];
      const rp = pianoStudioBase({ ...opts, cessioni: prova });
      if (persi(rp, m) < persi(best, m) && nomi.every((x) => x === m || persi(rp, x) <= persi(r, x))) { cessioni = prova; best = rp; fatto = true; break; }
    }
    if (!fatto) aiutabili.delete(m);
  }
  if (best === r) return r;
  const concentrati = [...new Set(cessioni.map((c) => c.a))].map((m) => ({ materia: m, fino: esami[m], prestiti: cessioni.filter((c) => c.a === m).map((c) => ({ materia: c.da, giorni: c.max })) }));
  return { ...best, concentrati };
}

function pianoStudioBase({ da, a, materie = [], giorniRipasso = 10, lezioni = [], fatti = null, oggi = null, manuali = null, esami = null, liberi = null, cessioni = [], postiTolti = null } = {}) {
  if (!da || !a || toMs(a) < toMs(da)) return { giorni: {}, fineStudio: null, totali: {}, indietro: [], fine: a || null, esami: {}, liberi: [], tagliati: [], nonCiStanno: [] };
  const aMano = Boolean(manuali && Object.keys(manuali).length);
  // Regola standard: il calendario a mano arriva fino al giorno dell'ultimo esame (anche oltre `a`), e ogni materia ha posti
  // fino al giorno prima del suo. `esami`: { materia: "2027-01-11" }; `liberi`: giorni in cui non si studia.
  const esamiMap = esami || {};
  const fine = aMano ? [a, ...Object.values(esamiMap).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || ""))].reduce((x, y) => (y > x ? y : x)) : a;
  const liberiSet = new Set(Array.isArray(liberi) ? liberi : []);
  const tutti = dateRange(da, fine);
  const ripasso = Math.min(Math.max(0, giorniRipasso), Math.max(0, tutti.length - 1));
  const fineStudio = tutti[tutti.length - 1 - ripasso];
  const giorni = Object.fromEntries(tutti.map((k) => [k, []]));
  const totali = {};
  const indietro = [];
  const fattiU = fatti?.unita || {};

  for (const m of aMano ? [] : materie) {
    const unita = Math.max(0, Math.floor(Number(m.unita) || 0));
    const primo = Math.max(1, Math.floor(Number(m.da) || 1));
    const giorniOk = Array.isArray(m.giorni) && m.giorni.length ? m.giorni : [0, 1, 2, 3, 4, 5, 6];
    const eleggibili = tutti.filter((k) => k <= fineStudio && giorniOk.includes(weekday(k)) && !liberiSet.has(k));
    totali[m.nome] = { unita, giorniDiStudio: eleggibili.length };
    if (!unita || !eleggibili.length) continue;
    const mio = fattiU[m.nome] || [];
    const voce = (k, s, e, extra = {}) => ({ tipo: "studio", materia: m.nome, testo: rangeLabel(m.etichetta || "Unità", s, e), nota: m.nota || null, da: s, a: e, stato: covered(mio, s, e) ? "fatto" : "da fare", ...extra });
    // il piano "originale": le unità spalmate su tutti i giorni di studio
    let dato = 0;
    const originale = new Map();
    eleggibili.forEach((k, i) => {
      const fino = Math.floor(((i + 1) * unita) / eleggibili.length);
      if (fino > dato) originale.set(k, [primo + dato, primo + fino - 1]);
      dato = fino;
    });
    if (!oggi) { for (const [k, [s, e]] of originale) giorni[k].push(voce(k, s, e)); continue; }
    // i giorni passati restano com'erano: fatti o saltati
    const passati = eleggibili.filter((k) => k < oggi), futuri = eleggibili.filter((k) => k >= oggi);
    for (const k of passati) { const r = originale.get(k); if (r) giorni[k].push(voce(k, r[0], r[1], { stato: covered(mio, r[0], r[1]) ? "fatto" : "saltato" })); }
    // quello che manca (arretrati compresi) si ridistribuisce da oggi in poi
    const mancanti = [];
    for (let u = primo; u < primo + unita; u++) if (!covered(mio, u, u)) mancanti.push(u);
    const arretrati = passati.reduce((n, k) => { const r = originale.get(k); return r ? n + (r[1] - r[0] + 1 - unitsIn(mio, r[0], r[1])) : n; }, 0);
    if (arretrati > 0) indietro.push({ materia: m.nome, unita: arretrati, ridistribuite: futuri.length > 0 });
    if (!futuri.length) continue;
    let preso = 0;
    futuri.forEach((k, i) => {
      const fino = Math.floor(((i + 1) * mancanti.length) / futuri.length);
      if (fino <= preso) return;
      for (const [s, e] of runs(mancanti.slice(preso, fino))) giorni[k].push(voce(k, s, e));
      preso = fino;
    });
  }

  // gli ultimi giorni: prima ripasso e simulazioni a rotazione, poi i temi d'esame completi
  const finali = tutti.filter((k) => k > fineStudio);
  const nomi = materie.map((m) => m.nome);
  const altro = new Set(fatti?.altro || []);
  // una voce spostata ricorda il giorno in cui era scritta (`origine`): il "fatto" si segna su quel giorno, così non si perde
  // quando il calendario si riassesta
  const metti = (k, v) => giorni[k].push({ ...v, stato: altro.has(chiaveAltro(v, v.origine || k)) ? "fatto" : oggi && k < oggi ? "saltato" : "da fare" });
  let tagliati = [], nonCiStanno = [];
  if (aMano) {
    const scritte = (k) => (Array.isArray(manuali[k]) ? manuali[k] : []).filter((it) => it?.materia && it?.testo)
      .map((it) => ({ tipo: "manuale", materia: String(it.materia), testo: String(it.testo), nota: it.nota ? String(it.nota) : null, manuale: true, fascia: it.fascia === "mattina" || it.fascia === "pomeriggio" ? it.fascia : null, ...(it.fisso === true ? { fisso: true } : {}), ...(it.postoSpostato?.da && it.postoSpostato?.visto ? { postoSpostato: it.postoSpostato } : {}) }));
    if (!oggi) {
      for (const k of tutti) for (const v of scritte(k)) metti(k, v);
    } else {
      // Il riassestamento: ogni materia scorre SOLO sui suoi posti (Algebra solo la domenica), mai su quelli di un'altra. Le voci
      // saltate dei giorni passati e quelle ancora da fare si mettono in fila (prima le arretrate) e la fila si versa nei posti
      // della materia, nell'ordine del calendario. Ogni cosa non fatta prende il posto successivo della materia, e quello che c'era
      // lì passa al successivo, e così via. Lezioni, ripassi, simulazioni e temi scorrono insieme; gli esercizi hanno una fila a
      // parte e restano nei giorni degli esercizi. Un posto è una voce ancora da fare di un giorno: i giorni liberi non ne hanno
      // e restano liberi; le voci già fatte restano dove sono.
      const gruppi = new Map();
      const gr = (v) => { const genere = /^esercizi/i.test(v.testo) ? "esercizi" : "lezioni"; const id = `${v.materia}|${genere}`; if (!gruppi.has(id)) gruppi.set(id, { materia: v.materia, genere, fila: [], posti: [], fasce: {}, fatte: [] }); return gruppi.get(id); };
      let ultimoScritto = da;
      const donati = [];
      const usati = new Map();
      const scambi = [];   // voci trascinate: quale posto della fila resta e quale sparisce (vedi sotto)
      for (const k of tutti) {
        for (const v of scritte(k)) {
          // una voce trascinata più in là non allunga il calendario scritto: sennò i posti in più si spostavano con lei
          if (!v.fisso) ultimoScritto = k;
          const fatta = altro.has(chiaveAltro(v, k));
          // vale finché la voce sta dove l'hai messa (o l'hai fatta); se il giorno passa senza farla torna in fila come le altre
          if (v.postoSpostato && (fatta || (k >= oggi && !liberiSet.has(k)))) scambi.push({ g: gr(v), ...v.postoSpostato });
          if (fatta) { gr(v).fatte.push({ k, fin: k }); metti(k, v); continue; }
          // spostata a mano (trascinata nel calendario): resta nel giorno scelto, fuori dalla fila che scorre. Se il giorno passa senza
          // farla, o diventa libero, torna una voce come le altre e scivola sul prossimo posto della sua materia.
          if (v.fisso && k >= oggi && !liberiSet.has(k)) { metti(k, v); continue; }
          const g = gr(v);
          g.fasce[v.fascia || "-"] = (g.fasce[v.fascia || "-"] || 0) + 1;
          if (liberiSet.has(k)) { g.fila.push({ v, k, libero: true }); continue; }   // giorno libero: la voce non sta lì, passa al prossimo posto
          if (k < oggi) { metti(k, v); g.fila.push({ v, k }); continue; }   // saltata: resta nel suo giorno come "saltato" e si recupera più avanti
          g.fila.push({ v, k });
          // prestato a una materia con l'esame più vicino: il posto va a lei (sotto), non a questa
          const cessione = cessioni.find((c) => c.da === v.materia && k < c.fino && (usati.get(c) || 0) < c.max);
          // un posto dal giorno dell'esame in poi non riceve niente: le voci spostate arrivano al massimo al giorno prima
          const esameMio = esamiMap[v.materia];
          if (cessione) { usati.set(cessione, (usati.get(cessione) || 0) + 1); donati.push({ k, fascia: v.fascia, a: cessione.a }); } else if (!esameMio || k < esameMio) g.posti.push({ k, fascia: v.fascia });
        }
      }
      // se una fila è più lunga dei suoi posti, prima si toglie un ripasso o una simulazione della stessa materia (dal fondo) e il
      // suo posto passa a chi non ci stava; quello che non ci sta comunque resta segnalato
      // Prima di togliere qualcosa si usano i posti in più: i giorni della materia (quelli che ha scelto) dopo l'ultimo giorno scritto
      // del calendario, fino al giorno prima del suo esame, saltando i giorni liberi. Un posto per fascia al giorno.
      const presi = new Set();
      const fasciaDi = (g) => (Object.entries(g.fasce).sort((x, y) => y[1] - x[1])[0] || ["-"])[0];
      // Una voce tolta (eliminata) deve liberare solo il posto in cui si VEDEVA, non quello in cui era scritta (stessa regola di postoSpostato).
      for (const pt of Array.isArray(postiTolti) ? postiTolti : []) {
        if (!pt?.materia || !pt?.da || !pt?.visto) continue;
        if (pt.visto < oggi && pt.da < oggi) continue;
        scambi.push({ g: gr({ materia: pt.materia, testo: pt.genere === "esercizi" ? "esercizi" : "" }), ...pt });
      }
      // Una voce trascinata deve muoversi da sola (8 dic 2026): il posto che si libera è quello in cui la VEDEVI, non quello del
      // giorno in cui era scritta. Quindi il posto del giorno scritto resta alle altre, e quello visto sparisce.
      for (const s of scambi) {
        if (s.da >= oggi && !liberiSet.has(s.da)) { s.g.posti.push({ k: s.da, fascia: s.daFascia || null }); if (s.da > ultimoScritto) ultimoScritto = s.da; }
      }
      for (const s of scambi) {
        let i = s.g.posti.findIndex((p) => p.k === s.visto && (p.fascia || null) === (s.vistoFascia || null));
        if (i < 0) i = s.g.posti.findIndex((p) => p.k === s.visto);
        if (i >= 0) s.g.posti.splice(i, 1);
        presi.add(`${s.g.materia}|${s.visto}|${s.vistoFascia || "-"}`);
        presi.add(`${s.g.materia}|${s.visto}|${fasciaDi(s.g)}`);
      }
      // il prossimo posto in più: un giorno della materia dopo l'ultimo giorno scritto (e dopo `dopo`), prima del suo esame,
      // che non sia libero
      const postoExtra = (g, dopo = "") => {
        const mat = materie.find((m) => m.nome === g.materia);
        const esame = esamiMap[g.materia];
        if (!esame || !Array.isArray(mat?.giorni) || !mat.giorni.length) return null;
        const fascia = fasciaDi(g);
        for (const k of tutti) {
          if (k <= ultimoScritto || k <= dopo || k < oggi || k >= esame || liberiSet.has(k) || !mat.giorni.includes(weekday(k))) continue;
          const id = `${g.materia}|${k}|${fascia}`;
          if (presi.has(id)) continue;
          presi.add(id);
          return { k, fascia: fascia === "-" ? null : fascia };
        }
        return null;
      };
      for (const g of gruppi.values()) while (g.fila.length > g.posti.length) { const extra = postoExtra(g); if (!extra) break; g.posti.push(extra); }
      // i posti ceduti vanno alla materia con l'esame vicino che ancora non ci sta
      for (const g of gruppi.values()) {
        while (g.fila.length > g.posti.length) { const i = donati.findIndex((d) => d.a === g.materia); if (i < 0) break; const [d] = donati.splice(i, 1); g.posti.push({ k: d.k, fascia: d.fascia }); }
        g.posti.sort((x, y) => (x.k < y.k ? -1 : x.k > y.k ? 1 : 0));
      }
      for (const g of gruppi.values()) {
        while (g.fila.length > g.posti.length) {
          let tolto = null;
          for (const h of gruppi.values()) {
            if (h.materia !== g.materia) continue;
            for (let i = h.fila.length - 1; i >= 0; i--) if (/ripasso|simulazion/i.test(h.fila[i].v.testo) && (!tolto || h.fila[i].k > tolto.item.k)) { tolto = { h, i, item: h.fila[i] }; break; }
          }
          if (!tolto) break;
          tolto.h.fila.splice(tolto.i, 1);
          tagliati.push(tolto.item.v);
          // se il ripasso tolto era di un altro genere, il SUO posto passa a chi non ci stava (e le voci dopo di lui restano dove sono);
          // se era dello stesso genere, quelle dopo di lui rientrano di un posto (l'arretrato è stato assorbito)
          if (tolto.h !== g && tolto.i < tolto.h.posti.length) { g.posti.push(...tolto.h.posti.splice(tolto.i, 1)); g.posti.sort((x, y) => (x.k < y.k ? -1 : x.k > y.k ? 1 : 0)); }
        }
        if (g.fila.length > g.posti.length) nonCiStanno.push(...g.fila.splice(g.posti.length).map((x) => x.v));
      }
      for (const g of gruppi.values()) g.fila.forEach((x, i) => { x.posto = g.posti[i]; });
      // Una sola fila per materia: ripassi, simulazioni e temi stanno nello stesso ordine del calendario, quindi restano dopo le
      // lezioni che li precedevano senza bisogno di una regola a parte.
      const fila = [];
      for (const g of gruppi.values()) {
        for (const x of g.fila) {
          const { v, k, posto } = x;
          if (!posto) { nonCiStanno.push(v); continue; }
          fila.push(x);
          if (k < oggi || x.libero || posto.k !== k || posto.fascia !== v.fascia) giorni[posto.k].push({ ...v, fascia: posto.fascia, origine: k, spostata: true, stato: "da fare" });
          else metti(k, v);
        }
      }
      // chi è rimasto indietro, per materia
      const arretrate = {};
      for (const { v, k, libero } of fila) if (k < oggi && !libero) arretrate[v.materia] = (arretrate[v.materia] || 0) + 1;
      for (const [materia, unita] of Object.entries(arretrate)) indietro.push({ materia, unita, ridistribuite: true });
    }
  } else if (nomi.length) {
    const temi = Math.min(nomi.length, Math.max(1, Math.floor(finali.length / 3)));
    const conta = Object.fromEntries(nomi.map((n) => [n, 0]));
    finali.forEach((k, i) => {
      const nome = nomi[i % nomi.length];
      if (i >= finali.length - temi) metti(k, { tipo: "tema", materia: nome, testo: "Tema d'esame completo" });
      else if (i < nomi.length) metti(k, { tipo: "ripasso", materia: nome, testo: "Ripasso" });
      else { conta[nome] += 1; metti(k, { tipo: "simulazione", materia: nome, testo: `Simulazione ${conta[nome]}` }); }
    });
  }

  // le lezioni fisse (dall'orario universitario) si mostrano a parte, per giorno della settimana
  for (const k of tutti) {
    for (const l of lezioni) if (Number(l.day) === weekday(k)) giorni[k].push({ tipo: "lezione", materia: l.subject || "Lezione", testo: `Lezione ${l.start}–${l.end}` });
  }
  const ultimoConVoci = aMano ? [...tutti].reverse().find((k) => giorni[k].some((v) => v.tipo !== "lezione")) || fineStudio : fineStudio;
  const esamiPerGiorno = {};
  for (const [materia, d] of Object.entries(esamiMap)) if (d && giorni[d]) (esamiPerGiorno[d] ||= []).push(materia);
  return { giorni, fineStudio: ultimoConVoci, totali, indietro, aMano, tagliati, nonCiStanno, fine, esami: esamiPerGiorno, liberi: [...liberiSet].filter((k) => giorni[k]) };
}

// Il giorno dell'esame di ogni materia, dagli esami dell'università (stesso nome senza numeri finali: "Fisica1" è "Fisica"; se

// IL modo di calcolare il piano a partire dai dati dell'università: lo usano tutte le schermate (Home, La tua giornata, Università)
// e l'agente. Prima ognuna copiava gli argomenti a mano, e una copia rimasta indietro (senza esami e giorni liberi) mostrava
// un piano diverso in 22 giorni su 47. `esami` si può passare già calcolato (Università lo tiene da parte); null se non c'è un piano.
export function pianoDaUniversita(plan, exams, oggi, esami = null) {
  if (!plan?.da || !plan?.a || !Array.isArray(plan.materie) || !plan.materie.length) return null;
  return pianoStudio({
    da: plan.da, a: plan.a, materie: plan.materie, giorniRipasso: plan.giorniRipasso, fatti: plan.fatti || null, oggi,
    manuali: plan.manuali || null, esami: esami || esamiPerMateria(plan.materie, exams, oggi), liberi: plan.liberi || null,
    postiTolti: plan.postiTolti || null,
  });
}

// ce n'è più d'uno vale il prossimo da oggi, altrimenti l'ultimo). Una materia può avere il suo `esame` scritto a mano, che vince.
export function esamiPerMateria(materie = [], exams = [], oggi = null) {
  const norm = (t) => String(t || "").toLowerCase().replace(/[\s\d]+$/g, "").trim();
  const out = {};
  for (const m of materie) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(m.esame || "")) { out[m.nome] = m.esame; continue; }
    const date = (exams || []).filter((e) => e?.date && norm(e.subject) === norm(m.nome)).map((e) => e.date).sort();
    const prossimo = date.find((d) => !oggi || d >= oggi);
    if (prossimo || date.length) out[m.nome] = prossimo || date[date.length - 1];
  }
  return out;
}

// Il tocco su una voce: restituisce i "fatti" aggiornati (la voce passa da da-fare a fatta, o viceversa). Pura: la usano il
// calendario in Università e "La tua giornata" nella Home, così segnano le cose allo stesso modo.
export function fattiDopoToggle(fatti, k, v) {
  const out = { unita: { ...(fatti?.unita || {}) }, altro: [...(fatti?.altro || [])] };
  if (v.tipo === "studio") out.unita[v.materia] = v.stato === "fatto" ? removeRange(out.unita[v.materia], v.da, v.a) : addRange(out.unita[v.materia], v.da, v.a);
  else {
    // Si salva quello che l'utente VEDE girato (fatta → da fare, da fare → fatta), non "il contrario di com'è sul server":
    // applicato a una copia fresca (1 dic 2026), il vecchio scambio toglieva una spunta già data altrove se lo schermo era indietro.
    const key = chiaveAltro(v, v.origine || k);
    const senza = out.altro.filter((x) => x !== key);
    out.altro = v.stato === "fatto" ? senza : [...senza, key];
  }
  return out;
}

// Cosa si studia in un giorno (senza le lezioni), in una riga: "Fisica: File 5 · Analisi: Lezione pp. 113–124"
export function studioDelGiorno(piano, key) {
  const voci = (piano?.giorni?.[key] || []).filter((v) => v.tipo !== "lezione" && v.stato !== "fatto");
  return voci.map((v) => `${v.materia}: ${v.testo}${v.nota ? ` (${v.nota})` : ""}`);
}

// Le frasi di cattura per i task di un intervallo di giorni, es. "Studiare Fisica: File 5 entro 2026-11-03".
export function frasiPerTask(piano, dal, al) {
  const out = [];
  for (const k of Object.keys(piano?.giorni || {}).sort()) {
    if (k < dal || k > al) continue;
    for (const v of piano.giorni[k]) if (v.tipo !== "lezione" && v.stato !== "fatto") out.push({ data: k, frase: `${v.tipo === "studio" ? "Studiare" : v.tipo === "tema" ? "Fare il" : "Fare"} ${v.materia}: ${v.testo}${v.nota ? ` (${v.nota})` : ""} entro ${k}` });
  }
  return out;
}
