import Anthropic from "@anthropic-ai/sdk";
import { SHOPPING_CATEGORIES, eVerduraLibera } from "./shoppingCategories.js";
import { WEEKDAY_KEYS, fixedMealsForGymTime } from "./dietPlan.js";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;
const FALLBACK_CATEGORY = "pasta e simili";
const UNITS = ["g", "ml", "pz"];

function extractJson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

// Quante volte ogni testo di pasto ricorre nella settimana, giorno per
// giorno secondo il calendario palestra: colazione salata solo se ci si
// allena la mattina, spuntino sostanzioso (il panino) solo se ci si
// allena pomeriggio o sera, a riposo né l'una né l'altro
// (fixedMealsForGymTime). Prima la lista contava lo spuntino
// sostanzioso sette volte a prescindere — il panino con le uova finiva
// in lista anche per i giorni senza palestra.
// Un elemento per pasto della settimana: "martedi:cena" + il testo di quel
// pasto. È l'unità che si può togliere dalla lista ("quella cena la salto").
export function weekMealSlots(dietPlan, gymSchedule, skipDays = []) {
  const slots = [];
  const add = (slot, text) => {
    if (typeof text === "string" && text.trim()) slots.push({ slot, text });
  };
  for (const day of WEEKDAY_KEYS) {
    if (skipDays.includes(day)) continue;
    const fixed = fixedMealsForGymTime(dietPlan.fixed, gymSchedule?.[day] || "riposo");
    add(`${day}:colazione`, fixed.colazione);
    add(`${day}:spuntinoMattina`, dietPlan.fixed.spuntinoMattina);
    add(`${day}:pranzo`, dietPlan.weekly?.[day]?.pranzo);
    add(`${day}:spuntinoPomeriggio`, fixed.spuntinoPomeriggio);
    add(`${day}:cena`, dietPlan.weekly?.[day]?.cena);
  }
  return slots;
}

// Il modello fa una cosa sola: LEGGE ogni pasto e lo scompone in
// prodotti con la quantità scritta nella dieta. Non somma, non
// arrotonda, non decide quante volte — quello lo fa il codice sotto,
// con il calendario palestra. Prima gli si chiedeva "la quantità totale
// della settimana" e usciva matematica da dieta o, peggio, quantità
// "pratiche" inventate ("1 confezione", "6 uova" dove la dieta ne
// prevede 4) — l'utente vuole i numeri della dieta, non i nostri.
const SYSTEM_PROMPT = `Ricevi i pasti di una dieta, uno per riga, ognuno con un numero. Per ogni pasto elenca i prodotti da comprare che contiene, con la quantità ESATTAMENTE come scritta nel testo.

Regole:
- Un prodotto = una cosa che si compra ("pane integrale", "uova", "petto di pollo"). Nome corto, minuscolo, senza parentesi né spiegazioni.
- Lo STESSO prodotto deve avere lo STESSO nome in tutti i pasti (sempre "pane integrale", mai una volta "pane" e una volta "pane integrale"), così le quantità si sommano.
- Quantità come nel testo: "amount" è il numero, "unit" è "g" (grammi), "ml" (millilitri) o "pz" (pezzi: uova, fette biscottate, mandorle, biscotti). "150gr" → amount 150, unit "g". "2 uova" → amount 2, unit "pz". Un intervallo "50-100gr" → amount 50, amountMax 100. Senza quantità nel testo ("velo di marmellata", "verdure a scelta libera") → amount null.
- Le alternative sono separate da "o", "oppure", "/" ("latte 200gr o yogurt 150gr", "5 mandorle o 3 noci o 4 nocciole", "pasta/riso 50gr"): prendi SOLO la prima opzione, con la sua quantità. Le alternative valgono solo dentro il loro gruppo: "con", "+", "e" e le virgole separano componenti DIVERSI del pasto, che vanno tutti in lista. Esempio: "Latte 200gr o yogurt 150gr con 4 Fette biscottate integrali o pane integrale 40gr con velo di marmellata oppure 6 biscotti. 5 mandorle o 3 noci" → latte 200 g, fette biscottate integrali 4 pz, marmellata (amount null), mandorle 5 pz.
- Marmellata e miele: se compaiono nel testo vanno SEMPRE in lista (marmellata, amount null), anche quando sono scritti accanto a un'alternativa che non hai scelto — si spalmano su qualunque opzione.
- Salta SOLO acqua, tè, infusi, tisane, sale, olio e le verdure a scelta libera / a volontà senza quantità ("verdure a scelta libera", "verdura libera", "insalata a volontà": NON vanno in lista). Tutto il resto va in lista anche se il testo non dà una quantità ("velo di marmellata" → marmellata con amount null): un prodotto senza numero è comunque da comprare.
- Un pasto libero ("pasto libero", "pizza o secondo libero", "cena libera") non ha prodotti: lista vuota per quel pezzo, gli altri ingredienti della riga restano.
- Reparto ("category") per ogni prodotto, esattamente uno tra: ${SHOPPING_CATEGORIES.map((c) => `"${c}"`).join(", ")}. Guida: latte, yogurt, uova, affettati, formaggi → "frigo"; pane → "panetteria"; fette biscottate, biscotti, cereali, marmellata, miele, frutta secca → "colazione"; pasta, riso, legumi in scatola → "pasta e simili"; tonno in scatola → "pesce".
- Rispondi SOLO con un oggetto JSON: {"1": [{"name": "...", "amount": 150, "amountMax": null, "unit": "g", "category": "..."}], "2": [...], ...} — una chiave per ogni numero di pasto ricevuto.`;

function formatAmount(amount, unit) {
  if (unit === "g" && amount >= 1000) return `${String(amount / 1000).replace(".", ",")} kg`;
  if (unit === "ml" && amount >= 1000) return `${String(amount / 1000).replace(".", ",")} l`;
  return `${String(amount).replace(".", ",")} ${unit}`;
}

// "550–800 g" quando la dieta dà intervalli, il numero secco altrimenti,
// niente quando almeno una ricorrenza non ha quantità (si compra "quanto
// basta", non si inventa un numero).
function formatQuantity(total) {
  // Stringa vuota qui sembrava un prodotto rotto/a metà nella lista
  // (CardSalute.js nasconde la quantità solo quando è "", quindi il nome
  // restava da solo, senza spiegazione — segnalato dall'utente come
  // "verdure" comparso dal nulla) — è invece un prodotto vero, del testo
  // della dieta ("verdure a scelta libera"), solo senza un numero da dare.
  if (total.unknown) return "quantità libera";
  if (total.max > total.min) {
    const a = formatAmount(total.min, total.unit);
    const b = formatAmount(total.max, total.unit);
    const [aNum, aUnit] = a.split(" ");
    return b.endsWith(` ${aUnit}`) ? `${aNum}–${b}` : `${a}–${b}`;
  }
  return formatAmount(total.min, total.unit);
}

function sanitizeIngredient(raw) {
  if (!raw || typeof raw.name !== "string" || !raw.name.trim()) return null;
  const amount = Number.isFinite(raw.amount) && raw.amount > 0 ? raw.amount : null;
  const amountMax = Number.isFinite(raw.amountMax) && raw.amountMax > (amount || 0) ? raw.amountMax : amount;
  return {
    name: raw.name.trim().toLowerCase(),
    amount,
    amountMax,
    unit: UNITS.includes(raw.unit) ? raw.unit : "pz",
    category: SHOPPING_CATEGORIES.includes(raw.category) ? raw.category : FALLBACK_CATEGORY,
  };
}

// Totale di una voce dai suoi pasti attivi (quelli non tolti con "off").
// Somme esatte, nessun arrotondamento a "confezioni" — i numeri restano
// quelli della dieta. Senza pasti attivi la voce è "inactive": resta nei
// dati (si può rimettere il pasto) ma la lista non la mostra.
export function itemFromParts(item) {
  const active = item.parts.filter((p) => !p.off);
  const unknown = active.some((p) => p.min === null);
  const total = {
    unit: item.partsUnit,
    unknown,
    min: unknown ? 0 : active.reduce((a, p) => a + p.min, 0),
    max: unknown ? 0 : active.reduce((a, p) => a + p.max, 0),
  };
  return {
    ...item,
    inactive: active.length === 0,
    quantity: formatQuantity(total),
    amount: unknown || active.length === 0 ? null : total.max,
    unit: unknown ? null : item.partsUnit,
  };
}

// Per prodotto: una "parte" per ogni pasto in cui compare (quantità del
// pasto, una volta sola). amount/unit in più rispetto alla sola stringa
// "quantity": servono a "ce l'ho già in parte" per sapere quanto manca
// senza dover riparlare al numero scritto nella stringa formattata. Assente
// per le voci "quantità libera": senza un numero non c'è da cui sottrarre.
export function aggregate(slots, parsedByIndex, texts) {
  const byName = new Map();
  texts.forEach((text, i) => {
    const ingredients = (parsedByIndex[String(i + 1)] || []).map(sanitizeIngredient).filter((x) => x && !eVerduraLibera(x));
    for (const { slot } of slots.filter((s) => s.text === text)) {
      for (const ing of ingredients) {
        const voci = byName.get(ing.name) || [];
        voci.push({ ...ing, slot });
        byName.set(ing.name, voci);
      }
    }
  });
  return [...byName.entries()].flatMap(([name, voci]) => perUnita(name, voci)).map(itemFromParts);
}

// Grammi e pezzi non si sommano ("125 g" + "1 yogurt" faceva "126 g"): una riga per unità. Le volte senza numero
// stanno nella prima riga, che diventa "quantità libera" (la loro unità è solo un riempitivo).
function perUnita(name, voci) {
  const unita = [...new Set(voci.filter((v) => v.amount !== null).map((v) => v.unit))];
  if (unita.length === 0) unita.push(voci[0].unit);
  return unita.map((unit, n) => ({
    name,
    category: voci[0].category,
    partsUnit: unit,
    parts: voci
      .filter((v) => (v.amount === null ? n === 0 : v.unit === unit))
      .map((v) => ({ slot: v.slot, min: v.amount, max: v.amountMax })),
  }));
}

// Il modello risponde SOLO in base al testo di ogni pasto: lo stesso testo dà sempre gli stessi prodotti, qualunque sia il calendario
// palestra o i giorni esclusi. Quindi la risposta si ricorda per testo (dietPlan.ingredientiCache, dentro la dieta: una dieta nuova la
// azzera da sola) e il modello viene chiamato solo per i testi che non ha ancora visto. PROMPT_VERSION cambia se cambia SYSTEM_PROMPT.
const PROMPT_VERSION = "1";
const chiaveCache = (testo) => `${PROMPT_VERSION}|${testo}`;

// I testi che non hanno ancora una risposta salvata.
export function testiMancanti(testi, cache = {}) {
  return testi.filter((t) => !Array.isArray(cache[chiaveCache(t)]));
}

// Mette insieme le risposte salvate e quelle nuove, nell'ordine dei testi (come si aspetta aggregate).
export function risposteComplete(testi, cache = {}, nuove = {}) {
  const out = {};
  testi.forEach((t, i) => {
    out[String(i + 1)] = cache[chiaveCache(t)] || nuove[chiaveCache(t)] || [];
  });
  return out;
}

// Tutti i testi che la dieta può mai mettere in lista, con qualunque calendario palestra: preparati una volta sola, cambiare
// giorni o allenamenti non richiede più il modello e la lista esce subito.
export function testiPossibili(dietPlan) {
  const testi = [];
  for (const orario of ["riposo", "mattina", "pomeriggio", "sera"]) {
    const calendario = Object.fromEntries(WEEKDAY_KEYS.map((g) => [g, orario]));
    testi.push(...weekMealSlots(dietPlan, calendario).map((s) => s.text));
  }
  return [...new Set(testi)];
}

// Le risposte del modello per i testi non ancora visti. Restituisce la memoria aggiornata, oppure null se il modello non risponde.
export async function preparaCache(dietPlan, testi = testiPossibili(dietPlan)) {
  const cacheVecchia = dietPlan?.ingredientiCache || {};
  const mancanti = testiMancanti(testi, cacheVecchia);
  if (mancanti.length === 0) return cacheVecchia;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  // i nomi già usati, perché lo stesso prodotto si sommi anche tra preparazioni diverse
  const giaUsati = [...new Set(Object.values(cacheVecchia).flat().map((x) => x?.name).filter(Boolean))];
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 6000,
      ...senzaPensiero(model),
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `${giaUsati.length ? `Nomi di prodotto già usati (riusali identici quando è lo stesso prodotto): ${giaUsati.join(", ")}\n\n` : ""}${mancanti.map((t, i) => `${i + 1}. ${t}`).join("\n")}` }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    if (!parsed || typeof parsed !== "object") return null;
    const nuove = {};
    mancanti.forEach((t, i) => {
      const v = parsed[String(i + 1)];
      if (Array.isArray(v)) nuove[chiaveCache(t)] = v;   // solo risposte valide: una risposta vuota per errore non si ricorda
    });
    return { ...cacheVecchia, ...nuove };
  } catch (error) {
    console.error("lista della spesa: estrazione fallita:", error);
    return null;
  }
}

// La lista si fa solo da un pulsante premuto (Parte 6). La preparazione dei testi avviene al caricamento della dieta (un'azione
// dell'utente, non all'apertura di una pagina): quando si preme, di norma è tutto già pronto e non si chiama nessun modello.
// Restituisce { items, cache } (la cache aggiornata da salvare nella dieta), oppure null se il modello non risponde.
export async function extractShoppingList(dietPlan, gymSchedule, skipDays = []) {
  const cacheVecchia = dietPlan?.ingredientiCache || {};
  const slots = weekMealSlots(dietPlan, gymSchedule, skipDays);
  const texts = [...new Set(slots.map((s) => s.text))];
  if (texts.length === 0) return { items: [], cache: cacheVecchia };
  let cache = cacheVecchia;
  if (testiMancanti(texts, cacheVecchia).length > 0) {
    cache = await preparaCache(dietPlan, [...new Set([...texts, ...testiPossibili(dietPlan)])]);
    if (!cache) return null;
  }
  const items = aggregate(slots, risposteComplete(texts, cache), texts);
  return { items, cache };
}
