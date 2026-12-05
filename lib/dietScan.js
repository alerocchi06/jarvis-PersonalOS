import Anthropic from "@anthropic-ai/sdk";
import { WEEKDAY_KEYS } from "@/lib/dietPlan";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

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

const SYSTEM_PROMPT = `Sei un assistente che trascrive schede di diete scritte da nutrizionisti (foto di documenti cartacei o digitali, anche più pagine) in una struttura dati precisa. Trascrivi fedelmente quello che leggi — non inventare né arrotondare quantità, non aggiungere consigli tuoi.

Rispondi SOLO con un oggetto JSON in questa forma esatta:
{
  "target": { "kcal": numero, "carbsG": numero, "proteinG": numero, "fatG": numero, "fiberG": numero, "waterLiters": numero o null },
  "fixed": {
    "colazioneDolce": "testo della colazione (versione dolce/normale)",
    "colazioneSalata": "testo della colazione salata, SE la scheda ne distingue due in base a quando ci si allena — altrimenti ripeti lo stesso testo di colazioneDolce",
    "spuntinoMattina": "testo dello spuntino di metà mattina",
    "spuntinoPomeriggioLeggero": "testo dello spuntino pomeridiano leggero (frutta/frutta secca)",
    "spuntinoPomeriggioSostanzioso": "testo dello spuntino pomeridiano più sostanzioso, SE la scheda ne distingue due — altrimenti ripeti lo stesso testo di spuntinoPomeriggioLeggero"
  },
  "notes": ["nota generale 1 (es. acqua, sale, olio)", "..."],
  "weekly": {
    "lunedi": { "colori": ["colore1", "colore2", "colore3"], "pranzo": "testo del pranzo", "cena": "testo della cena" },
    "martedi": { ... }, "mercoledi": { ... }, "giovedi": { ... }, "venerdi": { ... }, "sabato": { ... }, "domenica": { ... }
  },
  "preferred": ["elenco alimenti da preferire, un gruppo per riga"],
  "avoid": "testo unico con gli alimenti da evitare",
  "substitutions": {
    "carboidratiPranzo": ["riga di sostituzione 1", "..."],
    "secondiPiatti": ["Alimento quantità", "Alimento quantità", "..."],
    "secondiPiattiNota": "eventuale nota generale sui secondi (una frase, o stringa vuota se non c'è)",
    "verdure": "testo sulle sostituzioni di verdura"
  },
  "colors": { "Bianco": "alimenti bianchi", "Blu-Viola": "...", "Giallo-Arancio": "...", "Rosso": "...", "Verde": "..." },
  "seasonal": { "9": { "frutta": "...", "verdura": "..." } },
  "medicines": [
    { "name": "nome farmaco o integratore", "dose": "es. 1 compressa al giorno", "time": "orario di assunzione se la scheda lo indica, es. 08:00 — stringa vuota se non specificato", "startDate": "AAAA-MM-GG o null" }
  ],
  "doctor": { "name": "nome del professionista", "role": "es. Biologo Nutrizionista", "date": "data della scheda in italiano" }
}

Regole importanti:
- Nei pasti ("fixed", "pranzo", "cena") NON mettere le righe sull'acqua ("2 bicchieri d'acqua"), le bevande libere (tè, infusi, tisane) né l'orario tra parentesi: solo il cibo.
- Le ALTERNATIVE della scheda vanno conservate tutte, perché l'utente sceglierà cosa mangia. Scrivi ogni alternativa completa e separa le alternative "grandi" con " oppure ", mentre i componenti di una stessa alternativa si separano con ", " e le scelte piccole dentro un componente con " o ". Esempio di colazione (prima il blocco dolce con latte/yogurt, in fondo la salata): "Latte parzialmente scremato 150gr o yogurt bianco magro 125gr con 4 fette biscottate integrali o pane integrale 40gr con velo di marmellata o miele oppure 6 biscotti secchi ai cereali integrali oppure cereali integrali 40gr + 5 mandorle o 3 noci o 4 nocciole oppure pane integrale 50gr con affettato magro 50gr o parmigiano 40gr o ricotta 100gr o tonno 50gr o 1 uovo o salmone affumicato 50gr + verdure a scelta libera". Non usare ";" nelle alternative. Gli spuntini si scrivono interi, senza scomporli. Se la colazione offre più alternative (anche una dolce e una salata), mettile TUTTE in "colazioneDolce" così e ripeti lo stesso identico testo in "colazioneSalata".
- "weekly" DEVE avere tutte e sette le chiavi (lunedi, martedi, mercoledi, giovedi, venerdi, sabato, domenica). Se la scheda non varia pranzo/cena per giorno della settimana (piano fisso, o "giorno 1/2/3" che si ripete), usa lo stesso pranzo/cena per tutti e sette i giorni — non lasciare chiavi mancanti.
- Se "colori" (i colori di frutta/verdura consigliati) non sono specificati per giorno, usa un array vuoto [].
- Se un campo intero non è presente nella scheda (es. nessun farmaco/integratore, nessuna sezione stagionale), ometti quella chiave o mettila a null/array vuoto — non inventarla.
- "seasonal" ha come chiavi i numeri del mese (1-12) come stringhe, solo per i mesi che la scheda documenta esplicitamente.
- I numeri in "target" sono nella stessa unità della scheda (kcal e grammi) — solo cifre, senza unità di misura nel valore.
- "waterLiters" è la quantità d'acqua consigliata al giorno IN LITRI (es. "almeno 2,5 litri al dì" → 2.5) — cercala anche dentro le note generali se non è in una riga a parte. null se la scheda non la specifica affatto.
- Se la scheda è illeggibile o non è una dieta, rispondi con {"error": "non riesco a leggere questa scheda"}.`;

function fallbackFrom(weekly, key) {
  const days = WEEKDAY_KEYS.filter((k) => weekly[k]);
  if (days.length === 0) return { colori: [], pranzo: "", cena: "" };
  return weekly[days[days.length - 1]];
}

// Riempie i giorni mancanti ripetendo l'ultimo disponibile invece di
// lasciare la scheda vuota per quel giorno — una dieta parzialmente letta
// resta comunque utilizzabile, non si rompe il rendering di CardSalute.
function sanitizeWeekly(raw) {
  const weekly = {};
  for (const key of WEEKDAY_KEYS) {
    const day = raw?.[key];
    if (day && typeof day === "object") {
      weekly[key] = {
        colori: Array.isArray(day.colori) ? day.colori.filter((c) => typeof c === "string") : [],
        pranzo: typeof day.pranzo === "string" ? day.pranzo : "",
        cena: typeof day.cena === "string" ? day.cena : "",
      };
    }
  }
  for (const key of WEEKDAY_KEYS) {
    if (!weekly[key]) weekly[key] = fallbackFrom(weekly, key);
  }
  return weekly;
}

function str(v, fallback = "") {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

function strArray(v) {
  return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : [];
}

// Valida e riempie i buchi della struttura estratta dal modello — un JSON
// sintatticamente valido ma con pezzi mancanti/malformati non deve mandare
// in crash il rendering della scheda: qui si riportano sempre tutte le
// chiavi che CardSalute/CardNutrizione si aspettano, con valori vuoti dove
// manca l'informazione, mai `undefined`.
export function sanitizeDietPlan(parsed) {
  if (!parsed || typeof parsed !== "object" || parsed.error) return null;

  const t = parsed.target || {};
  const kcal = Number(t.kcal);
  if (!Number.isFinite(kcal) || kcal <= 0) return null; // senza un target kcal valido non è una dieta leggibile

  const target = {
    kcal: Math.round(kcal),
    carbsG: Number.isFinite(Number(t.carbsG)) ? Math.round(Number(t.carbsG)) : 0,
    proteinG: Number.isFinite(Number(t.proteinG)) ? Math.round(Number(t.proteinG)) : 0,
    fatG: Number.isFinite(Number(t.fatG)) ? Math.round(Number(t.fatG)) : 0,
    fiberG: Number.isFinite(Number(t.fiberG)) ? Math.round(Number(t.fiberG)) : 0,
    // Collegata all'obiettivo dell'abitudine "Acqua" (vedi
    // app/api/health/diet-scan/route.js) — null se la scheda non la dà,
    // niente da forzare in quel caso.
    waterLiters: Number.isFinite(Number(t.waterLiters)) && Number(t.waterLiters) > 0 ? Number(t.waterLiters) : null,
  };

  const f = parsed.fixed || {};
  const colazioneDolce = str(f.colazioneDolce);
  const spuntinoPomeriggioLeggero = str(f.spuntinoPomeriggioLeggero);
  const fixed = {
    colazioneDolce,
    colazioneSalata: str(f.colazioneSalata, colazioneDolce),
    spuntinoMattina: str(f.spuntinoMattina),
    spuntinoPomeriggioLeggero,
    spuntinoPomeriggioSostanzioso: str(f.spuntinoPomeriggioSostanzioso, spuntinoPomeriggioLeggero),
  };

  const s = parsed.substitutions || {};
  const substitutions = {
    carboidratiPranzo: strArray(s.carboidratiPranzo),
    secondiPiatti: strArray(s.secondiPiatti),
    secondiPiattiNota: str(s.secondiPiattiNota),
    verdure: str(s.verdure),
  };

  const colors = {};
  if (parsed.colors && typeof parsed.colors === "object") {
    for (const [k, v] of Object.entries(parsed.colors)) {
      if (typeof v === "string" && v.trim()) colors[k] = v.trim();
    }
  }

  const seasonal = {};
  if (parsed.seasonal && typeof parsed.seasonal === "object") {
    for (const [month, v] of Object.entries(parsed.seasonal)) {
      if (v && typeof v === "object" && (v.frutta || v.verdura)) {
        seasonal[month] = { frutta: str(v.frutta), verdura: str(v.verdura) };
      }
    }
  }

  // "medicines" è il nome nuovo (array, più di un farmaco/integratore
  // possibile) — "supplement" (singolare) è quello che le schede scansite
  // prima di questo cambio hanno già salvato in Supabase: lo si legge
  // ancora qui, una volta sola, così non sparisce dalla scheda di chi
  // l'aveva già caricata. Un orario mancante diventa "mattina", non
  // vuoto — un farmaco senza promemoria non serve a molto (richiesto
  // dall'utente).
  const rawMedicines = Array.isArray(parsed.medicines) && parsed.medicines.length > 0
    ? parsed.medicines
    : parsed.supplement && typeof parsed.supplement === "object"
      ? [parsed.supplement]
      : [];
  const medicines = rawMedicines
    .filter((m) => m && typeof m === "object" && str(m.name))
    .map((m) => ({
      name: str(m.name),
      dose: str(m.dose),
      time: str(m.time) || "mattina",
      startDate: str(m.startDate) || null,
    }));

  const doctor =
    parsed.doctor && typeof parsed.doctor === "object" && str(parsed.doctor.name)
      ? { name: str(parsed.doctor.name), role: str(parsed.doctor.role), date: str(parsed.doctor.date) }
      : null;

  return {
    target,
    fixed,
    notes: strArray(parsed.notes),
    weekly: sanitizeWeekly(parsed.weekly),
    preferred: strArray(parsed.preferred),
    avoid: str(parsed.avoid),
    substitutions,
    colors,
    seasonal,
    medicines,
    doctor,
    updatedAt: new Date().toISOString(),
  };
}

// Una o più foto della stessa scheda (pagine diverse) in un'unica chiamata,
// così il modello vede tutto insieme invece di dover unire pezzi letti
// separatamente. Mai automatica: parte solo da un pulsante premuto in
// Salute, come ogni altra chiamata al modello in questo progetto.
export async function extractDietPlan(images, testo = "") {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const content = [
      ...images.map(({ base64Image, mediaType }) => ({
        type: "image",
        source: { type: "base64", media_type: mediaType, data: base64Image },
      })),
      ...(testo ? [{ type: "text", text: `Testo della scheda (da un file):\n\n${testo}` }] : []),
      { type: "text", text: "Trascrivi questa scheda dieta secondo lo schema JSON indicato." },
    ];
    // 4096 non bastava per una scheda vera su più pagine — verificato dal
    // vivo: la risposta si tagliava a metà (stop_reason "max_tokens"),
    // JSON incompleto, scartato in sanitizeDietPlan senza un errore
    // esplicito da nessuna parte. Con thinking disattivato tutto il
    // budget va nel testo vero, quindi si può alzare senza sprecare nulla.
    const response = await client.messages.create({
      model,
      max_tokens: 8192,
      ...senzaPensiero(model),
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    const sanitized = sanitizeDietPlan(parsed);
    if (!sanitized) {
      // Qui non c'è un'eccezione da loggare, solo un risultato che non
      // passa la validazione — senza questo non si vede mai perché (è
      // già capitato: risposta tagliata a metà per max_tokens troppo
      // basso, scoperta solo grazie a questo log).
      console.error("dieta: risposta del modello non valida. stop_reason:", response.stop_reason, "testo:", text.slice(0, 2000));
    }
    return sanitized;
  } catch (error) {
    console.error("dieta: lettura foto fallita:", error);
    return null;
  }
}
