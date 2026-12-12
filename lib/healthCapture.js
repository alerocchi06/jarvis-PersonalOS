// Misure di salute scritte nella barra di cattura ("glicemia 440", "peso
// 72,5", "8000 passi", "dormito 7 ore"). Lettura a regole, senza modello:
// il numero va nel campo giusto di health, lo stesso che riempie la
// Scorciatoia di Apple Salute (vedi app/api/health/import).
const NUM = "(\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?)";

const METRICS = [
  { field: "weight", kw: "(?:peso|pesato|pesata|pesavo|bilancia)", min: 20, max: 300, round2: true },
  { field: "steps", kw: "(?:passi)", min: 1, max: 200000, integer: true },
  { field: "sleepHours", kw: "(?:sonno|dormito|dormita|ore di sonno)", min: 0.5, max: 24 },
];

function parseNumber(raw) {
  const s = /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, "") : raw.replace(",", ".");
  return Number(s);
}

// "72 kg stamattina" è il tuo peso; "panca 100 kg" o "25 kg di crocchette" no: kg e chili da soli contano solo se la
// frase è tutta lì.
const SOLO_CHILI = /^\s*(\d{2,3}(?:[.,]\d+)?)\s*(?:kg|chili)(?:\s+(?:stamattina|stamani|oggi|stasera))?\s*[.!]?\s*$/;

export function extractHealthMetrics(text) {
  if (typeof text !== "string") return null;
  // "pesato 80 g di riso": grammi e millilitri sono cibo, non una misura del corpo
  const lower = text.toLowerCase().replace(/\d+(?:[.,]\d+)?\s*(?:g|gr|grammi|ml)\b/g, " ").replace(SOLO_CHILI, "peso $1");
  const found = {};
  for (const m of METRICS) {
    // Il numero più vicino alla parola chiave, prima o dopo — ma senza
    // un'altra misura in mezzo: in "5000 passi e peso 70" il 70 è del peso,
    // non dei passi.
    const others = METRICS.filter((o) => o !== m).map((o) => o.kw).join("|");
    const otherKw = others ? new RegExp(`\\b(?:${others})\\b`) : null;
    const clean = (gap) => !otherKw || !otherKw.test(gap);
    const after = lower.match(new RegExp(`\\b${m.kw}\\b([^\\d]{0,18})${NUM}`));
    const before = lower.match(new RegExp(`${NUM}([^\\d]{0,12})\\b${m.kw}\\b`));
    const candidates = [];
    if (after && clean(after[1])) candidates.push({ raw: after[2], gap: after[1].length });
    if (before && clean(before[2])) candidates.push({ raw: before[1], gap: before[2].length });
    candidates.sort((a, b) => a.gap - b.gap);
    const raw = candidates[0]?.raw;
    if (!raw) continue;
    let value = parseNumber(raw);
    if (!Number.isFinite(value) || value < m.min || value > m.max) continue;
    if (m.integer) value = Math.round(value);
    if (m.round2) value = Math.round(value * 100) / 100;
    found[m.field] = value;
  }
  return Object.keys(found).length > 0 ? found : null;
}
