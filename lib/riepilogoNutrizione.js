// Riepilogo calorie e macro di oggi a 0 token e 100% locale sul server (mai verso AI esterne).
// Modulo puro: zero rete, zero DB.

export function eRichiestaNutrizioneOggi(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/(calorie|kcal|macro|pasti)$/.test(s)) return true;
  return /^(?:quante\s+calorie\s+(?:ho\s+mangiato|mi\s+mancano|ho)(?:\s+oggi)?|calorie\s+di\s+oggi|macro\s+di\s+oggi|cosa\s+ho\s+mangiato\s+oggi)$/.test(s);
}

export function componiRiepilogoNutrizione({ dailyLog = null, calorieGoal = null } = {}) {
  const meals = Array.isArray(dailyLog?.meals) ? dailyLog.meals : [];
  if (!meals.length) {
    return `🍽️ *Nutrizione di oggi*\nNessun pasto registrato finora.${calorieGoal ? ` Obiettivo: ${calorieGoal} kcal.` : ""}`;
  }
  let kcal = 0;
  let prot = 0;
  let carb = 0;
  let fat = 0;
  for (const m of meals) {
    kcal += Number(m?.calories) || 0;
    prot += Number(m?.protein) || 0;
    carb += Number(m?.carbs) || 0;
    fat += Number(m?.fat) || 0;
  }
  kcal = Math.round(kcal);
  prot = Math.round(prot);
  carb = Math.round(carb);
  fat = Math.round(fat);

  const righe = ["🍽️ *Nutrizione di oggi*"];
  if (calorieGoal && calorieGoal > 0) {
    const diff = calorieGoal - kcal;
    const stato = diff >= 0 ? `mancano ${diff} kcal` : `oltre di ${Math.abs(diff)} kcal`;
    righe.push(`Calorie: *${kcal} / ${calorieGoal} kcal* (${stato})`);
  } else {
    righe.push(`Calorie: *${kcal} kcal*`);
  }
  if (prot || carb || fat) {
    righe.push(`Macro: ${prot}g proteine · ${carb}g carboidrati · ${fat}g grassi`);
  }
  righe.push("", "Pasti segnati:");
  for (const m of meals.slice(0, 8)) {
    const nome = String(m?.name || m?.description || "Pasto").trim();
    const k = Number(m?.calories) ? ` (${Math.round(m.calories)} kcal)` : "";
    righe.push(`• ${nome}${k}`);
  }
  return righe.join("\n");
}
