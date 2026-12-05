// Il bilancio delle ore (5 dic 2026, brainstorming con Gemini e Groq): quante ore VOLEVI dare a studio, sport, amici e svago nella
// settimana, e quante ne hai date DAVVERO. Si conta solo il tempo certo (regola concordata nella discussione): impegni già passati con
// un orario (calendario, appuntamenti, lezioni) e task chiusi con una durata scritta ("⏱ stima: 30min · reale: 45min"). Niente stime
// dell'AI: quello che non si sa non si conta, e la scheda lo dice. La categoria viene dalle parole del titolo.
// Pura: provata in tests/bilancioOre.test.mjs. Scheda: components/CardBilancioOre.js (Review).
import { timeInfoFrom } from "./crmHelpers.js";

export const CATEGORIE = ["studio", "sport", "amici", "svago"];
export const NOMI = { studio: "Studio", sport: "Sport", amici: "Amici", svago: "Svago", altro: "Altro" };

// radici con \w* (ripass → ripassare, allenament → allenamento); le parole corte restano intere ("poli" non deve prendere "politica")
const REGOLE = [
  ["studio", /\b(lezion\w*|esam[ei]|appell\w*|orale|scritto|laboratori\w*|esercitazion\w*|ricevimento|studi\w*|ripass\w*|tesi|universit\w*|poli|biblioteca|compiti|corso)\b/i],
  ["sport", /\b(palestra|allenament\w*|allenar\w*|gym|calcetto|padel|piscina|nuot\w*|corsa|correre|tennis|yoga|bici|camminata)\b/i],
  ["amici", /\b(cena con|pranzo con|aperitiv\w*|festa|compleanno|uscita|serata|birra|caff[eè] con|amici)\b/i],
  ["svago", /\b(cinema|film|serie|concerto|teatro|mostra|museo|partita|stadio|gioc\w*|f1|formula 1|gran premio|motogp|libro|legger\w*)\b/i],
];

export function categoriaDi(titolo) {
  const t = String(titolo || "");
  for (const [cat, re] of REGOLE) if (re.test(t)) return cat;
  return "altro";
}

/** Le ore vere della settimana [da, a] (giorni ISO compresi, ora di Roma), fino ad `adessoMs`. → { studio: 4.5, sport: 2, … } */
export function oreVere({ eventi = [], tasks = [], da, a, adessoMs = Date.now() }) {   // senza adessoMs: adesso (prima: NaN, ore azzerate)
  const ore = Object.fromEntries([...CATEGORIE, "altro"].map((c) => [c, 0]));
  const giorno = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
  const dentro = (iso) => { const g = giorno(iso); return g >= da && g <= a; };
  const visti = new Set();
  for (const e of eventi) {
    if (!e?.start || !e?.end || e.allDay || !dentro(e.start)) continue;
    const s = Date.parse(e.start), f = Math.min(Date.parse(e.end), adessoMs);
    const minuti = (f - s) / 60000;
    if (!(minuti > 0) || minuti > 12 * 60) continue;                    // niente eventi futuri, niente eventi di più giorni
    const chiave = `${e.title}|${e.start}`;
    if (visti.has(chiave)) continue;                                     // la stessa lezione da due fonti conta una volta
    visti.add(chiave);
    ore[categoriaDi(`${e.title} ${e.calendar || ""}`)] += minuti / 60;
  }
  for (const t of tasks) {
    if (!t?.completedAt || !dentro(t.completedAt)) continue;
    const info = timeInfoFrom(t.note);
    const minuti = info ? (info.actual > 0 ? info.actual : info.estimate) : 0;
    if (minuti > 0 && minuti <= 12 * 60) ore[categoriaDi(t.title)] += minuti / 60;
  }
  for (const k of Object.keys(ore)) ore[k] = Math.round(ore[k] * 10) / 10;
  return ore;
}

/** Le ore volute dalla nota ("studio=20;sport=5") e il contrario. Solo le categorie note, da 0 a 80 ore. */
export function leggiObiettivi(testo) {
  const out = {};
  for (const pezzo of String(testo || "").split(";")) {
    const [k, v] = pezzo.split("=").map((x) => x?.trim());
    const n = Number(String(v || "").replace(",", "."));
    if (CATEGORIE.includes(k) && Number.isFinite(n) && n >= 0 && n <= 80) out[k] = Math.round(n * 2) / 2;
  }
  return out;
}
export const scriviObiettivi = (obiettivi) => CATEGORIE.filter((c) => Number.isFinite(obiettivi?.[c])).map((c) => `${c}=${obiettivi[c]}`).join(";");

/** Le righe della scheda: [{ categoria, nome, volute, vere, perc }]: prima le categorie con un obiettivo, poi quelle con ore vere. */
export function righeBilancio(obiettivi = {}, vere = {}) {
  return [...CATEGORIE, "altro"]
    .filter((c) => Number.isFinite(obiettivi[c]) || (vere[c] || 0) > 0)
    .map((c) => {
      const volute = Number.isFinite(obiettivi[c]) ? obiettivi[c] : null;
      const v = vere[c] || 0;
      return { categoria: c, nome: NOMI[c], volute, vere: v, perc: volute ? Math.round((v / volute) * 100) : null };
    });
}
