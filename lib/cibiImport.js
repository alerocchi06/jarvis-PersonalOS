// Yazio e RENPHO → Jarvis, passando da Salute (13 nov 2026). Yazio scrive in Salute le calorie e i macro mangiati; la Scorciatoia
// li somma per il giorno e li manda qui. Pura: niente rete, niente database.
//
// Il totale di Yazio sta nel pasto del giorno con src "yazio" (UNO solo: ogni invio lo sostituisce, mai doppioni); i pasti scritti
// a mano o con la foto restano com'erano. Se scrivi lo stesso cibo sia su Yazio sia qui, il totale conta due volte: la fonte è una.

const LIMITI = { kcal: [0, 10000], protein: [0, 1000], carbs: [0, 2000], fat: [0, 1000] };

function numero(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(typeof v === "string" ? v.replace(",", ".").replace(/[^\d.\-]/g, "") : v);
  return Number.isFinite(n) ? n : null;
}

// { kcal, protein, carbs, fat } (anche come testo, "1850 kcal") → i numeri puliti, o null se le calorie mancano / sono fuori misura.
export function totaliDaSalute({ kcal, protein, carbs, fat } = {}) {
  const k = numero(kcal);
  if (k == null || k <= 0 || k > LIMITI.kcal[1]) return null;
  const pulito = (v, [min, max]) => { const n = numero(v); return n != null && n >= min && n <= max ? Math.round(n * 10) / 10 : 0; };
  return { calories: Math.round(k), protein: pulito(protein, LIMITI.protein), carbs: pulito(carbs, LIMITI.carbs), fat: pulito(fat, LIMITI.fat) };
}

// L'elenco dei pasti del giorno con il totale di Yazio aggiornato. Restituisce { meals, cambiato }.
export function unisciTotaleYazio(esistenti, totali, oraISO) {
  const vecchi = Array.isArray(esistenti) ? esistenti : [];
  const prima = vecchi.find((m) => m.src === "yazio");
  const senza = vecchi.filter((m) => m.src !== "yazio");
  if (!totali) return { meals: vecchi, cambiato: false };
  const uguale = prima && prima.calories === totali.calories && prima.protein === totali.protein && prima.carbs === totali.carbs && prima.fat === totali.fat;
  if (uguale) return { meals: vecchi, cambiato: false };
  const pasto = { id: prima?.id || `yazio-${oraISO.slice(0, 10)}`, time: prima?.time || oraISO, name: "Yazio — totale del giorno", ...totali, src: "yazio" };
  return { meals: [...senza, pasto], cambiato: true };
}

// Grasso corporeo: Salute lo dà come frazione (0,22) o come percentuale (22): si porta sempre in percentuale.
export function percentualeGrasso(v) {
  const n = numero(v);
  if (n == null || n <= 0) return null;
  const p = n <= 1 ? n * 100 : n;
  return p >= 2 && p <= 80 ? Math.round(p * 10) / 10 : null;
}
