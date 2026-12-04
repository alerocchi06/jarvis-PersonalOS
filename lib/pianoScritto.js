// "Incolla un piano scritto" (area A4, ispirata a Todoist "notes to tasks"): un piano scritto a mano o in un'altra app,
// incollato come testo, diventa una lista di voci da aggiungere al calendario — con anteprima e conferma, mai da solo.
// Niente AI: le righe hanno una forma semplice e si leggono con regole (gratis, prevedibili, provate in tests/pianoScritto.test.mjs).
//
// Forme accettate (una o più voci per data, separate da ";"):
//   25/11 Fisica: File 3; Analisi: pp. 10–20 (pomeriggio)
//   mer 26/11 - Algebra: Sett. 4
//   27/11
//   - Fisica: File 4 (mattina)
//   - Analisi: Lezione pp. 21–30
// Le date sono gg/mm (anche gg-mm, gg.mm, gg/mm/aaaa). L'anno, se manca, è quello che porta la data dentro il piano.
import { materiaDelPiano } from "./pianoStudioModifica.js";

const DATA = /^\s*(?:(?:lun|mar|mer|gio|ven|sab|dom)[a-zì]*\.?\s+)?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\s*[-–:]?\s*/i;
const pad = (n) => String(n).padStart(2, "0");

function chiaveData(g, m, a, plan) {
  const base = Number((plan?.da || "").slice(0, 4)) || new Date().getUTCFullYear();
  let anno = a ? (a.length === 2 ? 2000 + Number(a) : Number(a)) : base;
  let k = `${anno}-${pad(m)}-${pad(g)}`;
  if (!a && plan?.da && k < plan.da) k = `${anno + 1}-${pad(m)}-${pad(g)}`;   // il piano attraversa capodanno
  const d = new Date(`${k}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== k ? null : k;
}

// Una voce "Materia: testo (fascia)" → { materia, testo, fascia } oppure null
function leggiVoce(pezzo, plan) {
  const m = pezzo.match(/^\s*[-•*]?\s*([^:]+?)\s*:\s*(.+?)\s*$/);
  if (!m) return null;
  let testo = m[2];
  let fascia = null;
  const f = testo.match(/\s*\((mattina|pomeriggio)\)\s*$/i);
  if (f) { fascia = f[1].toLowerCase(); testo = testo.slice(0, f.index); }
  const materia = materiaDelPiano(plan, m[1]);
  return materia && testo.trim() ? { materia, testo: testo.trim(), fascia } : { scartata: true };
}

// → { voci: [{ a, materia, testo, fascia }], scartate: ["riga non capita", ...] }
export function leggiPianoScritto(testo, plan) {
  const voci = [], scartate = [];
  let giorno = null;
  for (const riga of String(testo || "").split(/\r?\n/)) {
    if (!riga.trim()) continue;
    let resto = riga;
    const d = riga.match(DATA);
    if (d) {
      giorno = chiaveData(Number(d[1]), Number(d[2]), d[3], plan);
      if (!giorno) { scartate.push(riga.trim()); continue; }
      resto = riga.slice(d[0].length);
      if (!resto.trim()) continue;   // solo la data: le voci arrivano nelle righe sotto
    }
    if (!giorno) { scartate.push(riga.trim()); continue; }
    for (const pezzo of resto.split(";")) {
      if (!pezzo.trim()) continue;
      const v = leggiVoce(pezzo, plan);
      if (!v || v.scartata) scartate.push(pezzo.trim());
      else voci.push({ a: giorno, ...v });
    }
  }
  return { voci, scartate };
}
