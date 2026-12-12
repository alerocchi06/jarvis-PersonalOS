// Funzioni pure per la registrazione veloce dei pasti:
// 1. Codice a barre (Open Food Facts, 100% gratuito, nessuna AI)
// 2. Copia dei pasti di ieri nella giornata di oggi (senza doppioni)

export function pulisciCodice(raw) {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const cifre = String(raw).replace(/[\s-]+/g, "");
  return /^\d{8,14}$/.test(cifre) ? cifre : null;
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

// Calcola calorie e macro per `grammi` a partire dai valori per 100g.
export function scalaPerGrammi(per100g, grammi) {
  const g = Number(grammi);
  if (!per100g || !Number.isFinite(g) || g <= 0) return null;
  const f = g / 100;
  return {
    grammi: Math.round(g),
    calories: Math.round((per100g.calories || 0) * f),
    protein: Math.round((per100g.protein || 0) * f * 10) / 10,
    carbs: Math.round((per100g.carbs || 0) * f * 10) / 10,
    fat: Math.round((per100g.fat || 0) * f * 10) / 10,
  };
}

// Estrae nome, marca e valori nutrizionali dalla risposta JSON v2 di Open Food Facts.
export function estraiProdottoOFF(payload, { grammi = null } = {}) {
  if (!payload || payload.status !== 1 || !payload.product) return null;
  const p = payload.product;
  const n = p.nutriments || {};

  const nomeBase = String(p.product_name_it || p.product_name || p.generic_name || "").trim();
  if (!nomeBase) return null;
  const marca = String(p.brands || "").split(",")[0].trim();
  const name = marca && !nomeBase.toLowerCase().includes(marca.toLowerCase()) ? `${nomeBase} (${marca})` : nomeBase;

  // kcal per 100g (se manca, prova a ricavarla da kJ / 4.184)
  let kcal100 = num(n["energy-kcal_100g"]);
  if (kcal100 == null) {
    const kj = num(n["energy-kj_100g"] ?? n.energy_100g);
    if (kj != null) kcal100 = Math.round(kj / 4.184);
  }
  const prot100 = num(n.proteins_100g) ?? 0;
  const carb100 = num(n.carbohydrates_100g) ?? 0;
  const fat100 = num(n.fat_100g) ?? 0;
  if (kcal100 == null && prot100 === 0 && carb100 === 0 && fat100 === 0) return null;

  const per100g = {
    calories: Math.round(kcal100 ?? (prot100 * 4 + carb100 * 4 + fat100 * 9)),
    protein: Math.round(prot100 * 10) / 10,
    carbs: Math.round(carb100 * 10) / 10,
    fat: Math.round(fat100 * 10) / 10,
  };

  const porzione = num(p.serving_quantity);
  const defaultGrams = porzione && porzione >= 5 && porzione <= 1000 ? Math.round(porzione) : 100;
  const gScelti = grammi != null && Number.isFinite(Number(grammi)) && Number(grammi) > 0 ? Number(grammi) : defaultGrams;
  const scalato = scalaPerGrammi(per100g, gScelti);

  return {
    name,
    brand: marca || null,
    per100g,
    defaultGrams,
    ...scalato,
  };
}

// Prepara i pasti da copiare da ieri a oggi: evita doppioni già presenti oggi e genera nuovi id.
export function preparaPastiCopiati(pastiIeri, pastiOggi = [], { nowIso, newId } = {}) {
  if (!Array.isArray(pastiIeri) || !pastiIeri.length) return [];
  const gia = new Set((pastiOggi || []).map((m) => String(m?.name || "").trim().toLowerCase()).filter(Boolean));
  const time = nowIso || new Date().toISOString();
  const makeId = typeof newId === "function" ? newId : () => crypto.randomUUID();
  const out = [];
  for (const m of pastiIeri) {
    const nome = String(m?.name || "").trim();
    if (!nome) continue;
    const chiave = nome.toLowerCase();
    if (gia.has(chiave)) continue;
    gia.add(chiave);
    out.push({
      id: makeId(),
      time,
      name: nome,
      calories: Number(m.calories) || 0,
      protein: Number(m.protein) || 0,
      carbs: Number(m.carbs) || 0,
      fat: Number(m.fat) || 0,
      estimated: m.estimated !== false,
      ...(m.dietMealKey ? { dietMealKey: m.dietMealKey } : {}),
    });
  }
  return out;
}
