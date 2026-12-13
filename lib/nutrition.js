import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { MODELLO_SONNET, MODELLO_HAIKU, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_HAIKU;
const VISION_MODEL = MODELLO_SONNET;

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

async function callModel(systemPrompt, userContent, temperature, maxTokens = 300) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: maxTokens,
      ...senzaPensiero(model),
      system: systemPrompt,
      messages: [{ role: "user", content: userContent }],
      // niente temperature: i modelli nuovi la rifiutano (5 dic 2026, passaggio a Sonnet 5.5); la varietà dei suggerimenti viene dal prompt
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    return extractJson(text);
  } catch {
    return null;
  }
}

function sanitizeMacros(parsed) {
  if (!parsed) return null;
  const calories = Number(parsed.calories);
  const protein = Number(parsed.protein);
  const carbs = Number(parsed.carbs);
  const fat = Number(parsed.fat);
  if (![calories, protein, carbs, fat].every(Number.isFinite)) return null;
  return {
    calories: Math.round(calories),
    protein: Math.round(protein),
    carbs: Math.round(carbs),
    fat: Math.round(fat),
  };
}

// Stima calorie e macro da una descrizione testuale (Parte 5.5). I valori
// sono stime e vanno marcati come tali finché l'utente non li corregge.
//
// dietContext (opzionale): quando il pasto viene registrato dalla scheda
// "La mia dieta" (CardSalute), ogni pasto veniva stimato da solo, senza
// sapere degli altri — cinque stime indipendenti, ognuna verosimile per
// conto suo, potevano sommare ben oltre il totale kcal della dieta
// (segnalato dall'utente: registrando tutti i pasti si sfora). Passare il
// totale della dieta e la descrizione degli altri pasti dà al modello lo
// stesso contesto che avrebbe un nutrizionista vero: stimare QUESTO pasto
// sapendo quanto resta nel budget della giornata, non alla cieca.
export async function estimateMeal(description, dietContext) {
  const contextNote =
    dietContext?.totalKcal && dietContext?.otherMeals?.length
      ? `\n\nQuesto pasto fa parte della dieta di oggi, che nel complesso deve stare intorno a ${dietContext.totalKcal} kcal totali. Gli altri pasti della stessa giornata sono: ${dietContext.otherMeals.join("; ")}. Stima le calorie di QUESTO pasto tenendo conto che, sommato agli altri, il totale della giornata deve restare vicino a ${dietContext.totalKcal} kcal — porzioni realistiche per una dieta pensata per quel totale, non porzioni gonfiate.`
      : "";
  const parsed = await callModel(
    `Sei un nutrizionista. Ricevi la descrizione di un pasto in italiano e stimi calorie e macronutrienti. Se la descrizione offre alternative ("A oppure B"), stima UNA sola alternativa (la prima), mai la somma. Rispondi SOLO in JSON: {"calories": numero, "protein": grammi, "carbs": grammi, "fat": grammi}.${contextNote}`,
    description
  );
  const macros = sanitizeMacros(parsed);
  if (macros) return { ...macros, estimated: true };
  // Stima fallita (rete, chiave, risposta illeggibile): niente numeri e
  // niente etichetta "stima" — prima usciva "0 kcal · stima", che sembra
  // una stima vera di zero. Con null la scheda mostra "— kcal" e invita
  // a scriverli a mano, come per un pasto catturato da Telegram.
  return { calories: null, protein: null, carbs: null, fat: null, estimated: false };
}

// Come estimateMeal, ma da una foto del piatto invece che da una
// descrizione scritta — stessa stima approssimativa, marcata "estimated"
// allo stesso modo, solo con una chiamata vision invece che testo.
const SISTEMA_FOTO = 'Sei un nutrizionista. Ricevi la foto di un piatto o di un\'etichetta nutrizionale e stimi nome del pasto, calorie e macronutrienti. Rispondi SOLO in JSON: {"name": "nome breve del piatto in italiano", "calories": numero, "protein": grammi, "carbs": grammi, "fat": grammi}.';

export async function estimateMealFromImage(base64Image, mediaType) {
  // Il cibo e le calorie sono dati di salute: sempre Anthropic (regola dell'8 nov 2026). La strada gratuita sul piatto non si usa più.
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || VISION_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 300,
      ...senzaPensiero(model),
      system:
        'Sei un nutrizionista. Ricevi la foto di un piatto o di un\'etichetta nutrizionale e stimi nome del pasto, calorie e macronutrienti. Rispondi SOLO in JSON: {"name": "nome breve del piatto in italiano", "calories": numero, "protein": grammi, "carbs": grammi, "fat": grammi}.',
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64Image } },
            { type: "text", text: "Cosa vedi in questa foto? Stima le sue calorie e i suoi macronutrienti." },
          ],
        },
      ],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    const macros = sanitizeMacros(parsed);
    const name = typeof parsed?.name === "string" ? parsed.name.trim() : "";
    if (!macros || !name) return null;
    return { name, ...macros, estimated: true };
  } catch {
    return null;
  }
}

// Fasce orarie larghe apposta — non serve precisione, serve solo capire se
// ci si aspetta uno spuntino o un pasto vero, e dimensionare il
// suggerimento di conseguenza invece di provare sempre a esaurire tutte le
// calorie rimaste in un colpo solo.
function momentoDellaGiornata(hour) {
  if (hour >= 6 && hour < 10) return "colazione";
  if (hour >= 10 && hour < 12) return "spuntino di metà mattina";
  if (hour >= 12 && hour < 15) return "pranzo";
  if (hour >= 15 && hour < 18) return "spuntino pomeridiano";
  if (hour >= 18 && hour < 22) return "cena";
  return "spuntino leggero serale";
}

// Un piccolo spunto di varietà, non un vincolo — il modello lo può ignorare
// se non si adatta alle calorie/macro rimasti. Senza questo, con lo stesso
// residuo di calorie il modello tende a convergere sempre sugli stessi
// piatti "sicuri" (segnalato dall'utente: sempre le stesse cose).
const SPUNTI_VARIETA = [
  "cucina mediterranea", "cucina asiatica", "colazione all'americana", "cucina messicana",
  "piatto vegetariano", "cucina giapponese", "street food", "cucina medio-orientale",
  "un classico della cucina italiana regionale", "cucina indiana",
];

// Un pasto concreto che stia nel budget di calorie rimasto oggi, tenendo
// conto anche di cosa è già stato mangiato e di che ora è — non solo "hai
// ancora 400 kcal", ma un suggerimento vero e proprio, dimensionato al
// momento della giornata, in italiano. Mai automatico: parte solo da un
// pulsante premuto (Parte 6), come ogni altra chiamata al modello in
// questo file.
export async function suggestMeal({ remainingCalories, calorieGoal, proteinSoFar, carbsSoFar, fatSoFar, hour, recentNames }) {
  const momento = momentoDellaGiornata(hour);
  const spunto = SPUNTI_VARIETA[Math.floor(Math.random() * SPUNTI_VARIETA.length)];
  const recentLine =
    recentNames && recentNames.length
      ? `\nGià mangiato o suggerito oggi, non ripetere: ${recentNames.join(", ")}.`
      : "";

  const parsed = await callModel(
    'Sei un nutrizionista pratico. Ricevi il momento della giornata, quante calorie restano oggi rispetto all\'obiettivo e quanti macronutrienti sono già stati mangiati. Suggerisci UN pasto o spuntino concreto, specifico e vario (non un\'idea generica, non sempre lo stesso tipo di piatto) — dimensionato per il momento della giornata: uno spuntino leggero se è metà mattina, metà pomeriggio o sera tardi, un pasto vero se è colazione, pranzo o cena. Non deve necessariamente esaurire tutte le calorie rimaste: dimensiona il suggerimento su quel momento, non sul residuo totale. Rispondi SOLO in JSON: {"suggestion": "nome del pasto o spuntino", "reason": "una frase breve sul perché", "calories": numero, "protein": grammi, "carbs": grammi, "fat": grammi}.',
    `Momento della giornata: ${momento}. Obiettivo giornaliero: ${calorieGoal} kcal. Calorie rimaste oggi: ${remainingCalories} kcal. Già mangiato oggi: ${proteinSoFar}g proteine, ${carbsSoFar}g carboidrati, ${fatSoFar}g grassi.${recentLine}\nSe ha senso con le calorie e i macro rimasti, prendi ispirazione da: ${spunto}.`,
    1
  );
  if (!parsed || typeof parsed.suggestion !== "string" || !parsed.suggestion.trim()) return null;
  const macros = sanitizeMacros(parsed);
  if (!macros) return null;
  return { suggestion: parsed.suggestion.trim(), reason: typeof parsed.reason === "string" ? parsed.reason.trim() : "", ...macros };
}

// L'Algoritmo Svuota-Frigo: una ricetta vera (ingredienti + passi), non
// solo un nome di piatto come suggestMeal sopra — pensata per usare
// soprattutto quello che hai già (dalla lista della spesa segnato "ce
// l'ho"/"ne ho un po'"), dimensionata sulle calorie che ti restano oggi.
// Il modello può comunque segnalare un paio di ingredienti mancanti se
// la ricetta ne ha davvero bisogno per stare in piedi — non forzata a
// usare SOLO la dispensa se il risultato sarebbe imbarazzante, ma onesta
// su cosa ti manca invece di fingere che tu abbia tutto.
export async function suggestFridgeRecipe({ pantryItems, remainingCalories, calorieGoal, hour }) {
  const momento = momentoDellaGiornata(hour);
  const pantryLine = pantryItems.length
    ? pantryItems.join(", ")
    : "(dispensa vuota o non segnata nella lista della spesa — proponi comunque qualcosa di semplice e dillo)";

  const parsed = await callModel(
    'Sei un cuoco pratico, non uno chef stellato. Ricevi cosa c\'è in dispensa/frigo, il momento della giornata e quante calorie restano oggi. Proponi UNA ricetta concreta e fattibile, pensata per usare soprattutto (idealmente solo) gli ingredienti della dispensa — se ne servono davvero un paio in più per reggere il piatto, elencali a parte come "da comprare", non fingere che bastino quelli che ci sono. Porzione singola, dimensionata al momento della giornata e alle calorie rimaste (non deve esaurirle tutte se è uno spuntino). Rispondi SOLO in JSON: {"title": "nome del piatto", "ingredients": ["ingrediente 1 con quantità", ...], "steps": ["passo 1", "passo 2", ...], "missing": ["eventuale ingrediente da comprare", ...] (array vuoto se non serve niente), "calories": numero, "protein": grammi, "carbs": grammi, "fat": grammi}.',
    `Momento della giornata: ${momento}. Obiettivo giornaliero: ${calorieGoal} kcal. Calorie rimaste oggi: ${remainingCalories} kcal. In dispensa: ${pantryLine}.`,
    // Niente temperature esplicita qui (a differenza di suggestMeal, che
    // usa 1 — il default, accettato): qualunque altro valore viene
    // rifiutato dal modello ("temperature è deprecato per questo
    // modello"), scoperto provando davvero.
    undefined,
    // Una ricetta vera (titolo + ingredienti + passi) non sta nei 300
    // token di default pensati per un nome di piatto solo (suggestMeal
    // sopra) — con quelli il JSON arrivava tagliato a metà e illeggibile.
    900
  );
  if (!parsed || typeof parsed.title !== "string" || !parsed.title.trim()) return null;
  const macros = sanitizeMacros(parsed);
  if (!macros) return null;
  const ingredients = Array.isArray(parsed.ingredients) ? parsed.ingredients.filter((i) => typeof i === "string" && i.trim()) : [];
  const steps = Array.isArray(parsed.steps) ? parsed.steps.filter((s) => typeof s === "string" && s.trim()) : [];
  const missing = Array.isArray(parsed.missing) ? parsed.missing.filter((m) => typeof m === "string" && m.trim()) : [];
  if (ingredients.length === 0 || steps.length === 0) return null;
  return { title: parsed.title.trim(), ingredients, steps, missing, ...macros };
}

// Ridistribuisce i macro quando l'utente corregge le calorie (Parte 5.5): la
// formula da sola ha infinite soluzioni, qui serve il modello. Se il modello
// non risponde, si scala quello che c'era in proporzione — meglio un numero
// plausibile che nessun numero.
export async function redistributeMacros(name, targetCalories, fallbackMacros) {
  const parsed = await callModel(
    "Sei un nutrizionista. Ricevi il nome di un pasto e un nuovo totale di calorie. Restituisci macronutrienti (proteine, carboidrati, grassi in grammi) plausibili, coerenti con 4 kcal/g per proteine e carboidrati e 9 kcal/g per i grassi, che sommino il più vicino possibile alle calorie date. Rispondi SOLO in JSON: {\"calories\": numero, \"protein\": grammi, \"carbs\": grammi, \"fat\": grammi}.",
    `Pasto: ${name}\nCalorie: ${targetCalories}`
  );
  const macros = sanitizeMacros(parsed);
  if (macros) return { ...macros, estimated: true };

  const prevTotal =
    (fallbackMacros?.protein || 0) * 4 + (fallbackMacros?.carbs || 0) * 4 + (fallbackMacros?.fat || 0) * 9;

  if (prevTotal > 0) {
    const ratio = targetCalories / prevTotal;
    return {
      calories: targetCalories,
      protein: Math.round((fallbackMacros.protein || 0) * ratio),
      carbs: Math.round((fallbackMacros.carbs || 0) * ratio),
      fat: Math.round((fallbackMacros.fat || 0) * ratio),
      estimated: true,
    };
  }

  return {
    calories: targetCalories,
    protein: Math.round((targetCalories * 0.3) / 4),
    carbs: Math.round((targetCalories * 0.4) / 4),
    fat: Math.round((targetCalories * 0.3) / 9),
    estimated: true,
  };
}
