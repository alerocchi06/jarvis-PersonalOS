// Lyfta → Jarvis (12 nov 2026): in palestra scrivi solo su Lyfta, gli esercizi arrivano qui da soli.
// Lyfta ha un'API pubblica di sola lettura (https://my.lyfta.app/developers): una chiave personale gratuita, che sta in
// LYFTA_API_KEY su Vercel. Qui sotto la parte PURA (da un allenamento di Lyfta alle voci di Jarvis, senza doppioni);
// la rete e il database stanno in `sincronizzaLyfta`.
import { getDateKey } from "./date.js";

const BASE = "https://my.lyfta.app/api/v1/workouts";
const ESERCIZI = "https://my.lyfta.app/api/v1/exercises";

// I gruppi muscolari di Lyfta (body_part_id), in italiano. Di ogni esercizio si tiene il primo (il principale).
const GRUPPI = { 1: "Cosce", 2: "Petto", 3: "Anche", 4: "Schiena", 5: "Braccia", 6: "Spalle", 7: "Avambracci", 8: "Polpacci", 9: "Collo", 10: "Cardio", 11: "Corpo intero", 12: "Addome", 17: "Bicipiti", 18: "Tricipiti", 19: "Quadricipiti", 20: "Femorali" };
export function gruppoDi(bodyPartId) {
  let ids = bodyPartId;
  if (typeof ids === "string") { try { ids = JSON.parse(ids); } catch { ids = []; } }
  const primo = Array.isArray(ids) ? Number(ids[0]) : NaN;
  return GRUPPI[primo] || null;
}

function numero(v) {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// "01:07:27" → 67 minuti (arrotondati); vuoto o non valido → null
export function minutiDa(durata) {
  const m = /^(\d+):(\d{2}):(\d{2})$/.exec(String(durata || "").trim());
  if (!m) return null;
  const tot = Number(m[1]) * 60 + Number(m[2]) + Math.round(Number(m[3]) / 60);
  return tot > 0 ? tot : null;
}

// Un esercizio di Lyfta → una voce di Jarvis (esercizio, serie, ripetizioni, peso). Conta solo le serie fatte con almeno
// una ripetizione; il peso è il più alto, le ripetizioni quelle di quella serie (come "il top set"). Senza serie valide: niente.
export function vocePerEsercizio(esercizio, workout, indice) {
  const nome = String(esercizio?.excercise_name || esercizio?.exercise_name || "").trim();
  if (!nome) return null;
  const serie = (Array.isArray(esercizio.sets) ? esercizio.sets : [])
    // NON si filtra su "is_completed": Lyfta lo lascia spento anche per allenamenti finiti e salvati (verificato sui tuoi dati: tutte le serie
    // di un allenamento vero erano "false"). L'API restituisce solo allenamenti salvati: fa fede che la serie abbia ripetizioni.
    .filter((s) => s)
    .map((s) => ({ reps: numero(s.reps), weight: numero(s.weight) }))
    .filter((s) => s.reps != null && s.reps > 0);
  if (!serie.length) return null;
  const top = serie.reduce((a, s) => ((s.weight ?? 0) > (a.weight ?? 0) ? s : a), serie[0]);
  // se Lyfta registra in libbre ("weight_unit": "lb") li porto in kg, come tutto il resto di Jarvis
  const perKg = String(workout.weight_unit || "").toLowerCase() === "lb" ? 0.45359237 : 1;
  const pesoKg = top.weight != null && top.weight > 0 ? Math.round(top.weight * perKg * 10) / 10 : null;
  // La data arriva anche senza fuso ("2026-11-11 17:50:47"): è in UTC (lo dice la documentazione), si legge come tale.
  const grezza = String(workout.workout_perform_date || "").trim();
  const quando = new Date(/[zZ]$|[+-]\d\d:?\d\d$/.test(grezza) ? grezza : `${grezza.replace(" ", "T")}Z`);
  if (Number.isNaN(quando.getTime())) return null;
  return {
    date: getDateKey(quando),
    voce: {
      exercise: nome,
      sets: serie.length,
      reps: top.reps,
      weight: pesoKg,
      // il gruppo muscolare principale (Cosce, Petto…), per la distribuzione dei muscoli
      gruppo: esercizio.gruppo || null,
      // la miniatura dell'esercizio (come su Lyfta); solo indirizzi https
      immagine: /^https:\/\//.test(String(esercizio.exercise_image || "")) ? String(esercizio.exercise_image) : null,
      // l'allenamento a cui appartiene (come la scheda di Lyfta): titolo, volume totale in kg e durata in minuti
      allenamento: {
        id: workout.id,
        titolo: String(workout.title || "").trim() || null,
        volume: numero(workout.total_volume) > 0 ? Math.round(numero(workout.total_volume) * perKg) : null,
        minuti: minutiDa(workout.workout_duration),
      },
      // tutte le serie, come su Lyfta (per il popup della Palestra): ripetizioni e peso di ognuna, in kg
      serie: serie.map((s) => ({ reps: s.reps, weight: s.weight != null && s.weight > 0 ? Math.round(s.weight * perKg * 10) / 10 : null })),
      at: new Date(quando.getTime() + indice).toISOString(),
      src: "lyfta",
      lyftaId: `${workout.id}:${esercizio.exercise_id ?? indice}`,
    },
  };
}

// Tutti gli allenamenti → { "AAAA-MM-GG": [voci] }
export function raggruppaPerGiorno(workouts) {
  const out = {};
  for (const w of workouts || []) {
    (w.exercises || []).forEach((e, i) => {
      const r = vocePerEsercizio(e, w, i);
      if (r) (out[r.date] ||= []).push(r.voce);
    });
  }
  return out;
}

// Le voci del giorno + quelle di Lyfta: una voce di Lyfta già presente (stesso lyftaId) viene sostituita (se l'hai corretta su
// Lyfta si aggiorna), quelle scritte a mano restano. Restituisce { workouts, cambiato }.
export function unisciVoci(esistenti, daLyfta) {
  const vecchie = Array.isArray(esistenti) ? esistenti : [];
  const ids = new Set(daLyfta.map((v) => v.lyftaId));
  const restano = vecchie.filter((v) => !(v.lyftaId && ids.has(v.lyftaId)));
  const uguali =
    restano.length + daLyfta.length === vecchie.length &&
    daLyfta.every((n) => vecchie.some((v) => v.lyftaId === n.lyftaId && v.sets === n.sets && v.reps === n.reps && (v.weight ?? null) === (n.weight ?? null) && v.exercise === n.exercise && JSON.stringify(v.serie || []) === JSON.stringify(n.serie || []) && JSON.stringify(v.allenamento || null) === JSON.stringify(n.allenamento || null) && (v.immagine || null) === (n.immagine || null) && (v.gruppo || null) === (n.gruppo || null)));
  return { workouts: [...restano, ...daLyfta], cambiato: !uguali };
}

// Dal calendario di Lyfta (GET /schedule) il prossimo allenamento non ancora fatto, da oggi in poi: { data, titolo }.
export function prossimoAllenamento(schedule, oggi) {
  const lista = (Array.isArray(schedule) ? schedule : [])
    .filter((w) => w && w.scheduled_date && !w.is_completed && String(w.scheduled_date).slice(0, 10) >= oggi)
    .map((w) => ({ data: String(w.scheduled_date).slice(0, 10), titolo: String(w.title || "").trim() }))
    .filter((w) => w.titolo)
    .sort((a, b) => a.data.localeCompare(b.data));
  return lista[0] || null;
}

export async function leggiProssimo(oggi) {
  const key = process.env.LYFTA_API_KEY;
  if (!key) return null;
  const a = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
  const res = await fetch(`https://my.lyfta.app/api/v1/schedule?from=${oggi}&to=${a}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const data = await res.json();
  return prossimoAllenamento(data.workouts, oggi);
}

export function lyftaConfigurata() {
  return Boolean(process.env.LYFTA_API_KEY);
}

// Scarica gli ultimi `giorni` giorni di allenamenti (le pagine da 100) e li scrive nei giorni di Jarvis.
export async function sincronizzaLyfta({ giorni = 14, updateDailyLog, segnaPalestra } = {}) {
  const key = process.env.LYFTA_API_KEY;
  if (!key) return { ok: false, error: "LYFTA_API_KEY non configurata" };
  const a = new Date();
  const da = new Date(a.getTime() - giorni * 86400000);
  const iso = (d) => d.toISOString().slice(0, 10);
  const workouts = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`${BASE}?from=${iso(da)}&to=${iso(a)}&limit=100&page=${page}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { ok: false, error: `Lyfta ha risposto ${res.status}` };
    const data = await res.json();
    workouts.push(...(data.workouts || []));
    if (page >= (data.total_pages || 1)) break;
  }
  // la durata sta solo nel riepilogo (/workouts/summary): si legge a parte e si attacca agli allenamenti per id
  try {
    const res = await fetch(`${BASE}/summary?limit=100`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const durate = new Map(((await res.json()).workouts || []).map((x) => [String(x.id), x.workout_duration]));
      for (const w of workouts) if (!w.workout_duration && durate.has(String(w.id))) w.workout_duration = durate.get(String(w.id));
    }
  } catch (error) {
    console.error("Lyfta: durate non lette (continuo senza):", error?.message || error);
  }
  // il gruppo muscolare sta nel catalogo degli esercizi che hai fatto (/exercises): si legge a parte e si attacca per exercise_id
  try {
    const res = await fetch(`${ESERCIZI}?limit=100`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const gruppi = new Map(((await res.json()).exercises || []).filter((e) => e.id != null).map((e) => [String(e.id), gruppoDi(e.body_part_id)]));
      for (const w of workouts) for (const e of w.exercises || []) if (!e.gruppo && gruppi.get(String(e.exercise_id))) e.gruppo = gruppi.get(String(e.exercise_id));
    }
  } catch (error) {
    console.error("Lyfta: gruppi muscolari non letti (continuo senza):", error?.message || error);
  }
  const perGiorno = raggruppaPerGiorno(workouts);
  let aggiornati = 0, voci = 0;
  for (const [date, nuove] of Object.entries(perGiorno)) {
    let cambiato = false;
    await updateDailyLog(date, (log) => {
      const r = unisciVoci(log.health?.workouts, nuove);
      cambiato = r.cambiato;
      return r.cambiato ? { ...log, health: { ...log.health, workouts: r.workouts } } : log;
    });
    if (cambiato) {
      aggiornati++;
      voci += nuove.length;
      if (segnaPalestra) await segnaPalestra(date).catch(() => {});
    }
  }
  return { ok: true, allenamenti: workouts.length, giorniAggiornati: aggiornati, vociScritte: voci };
}
