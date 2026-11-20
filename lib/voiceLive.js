import { APP } from "@/lib/app";
import { readProfile, readLiveSecondsThisMonth, addLiveSeconds, LIVE_MONTHLY_SECONDS_CAP } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { fetchT } from "@/lib/fetchTimeout";

// Conversazione a voce in tempo reale (OpenAI Realtime, via WebRTC): il
// browser parla direttamente con OpenAI usando un permesso temporaneo che
// nasce qui — la chiave vera non lascia mai il server. A pagamento a
// consumo, quindi due tetti duri: ogni conversazione dura al massimo
// MAX_SESSION_SECONDS e il mese al massimo LIVE_MONTHLY_SECONDS_CAP secondi
// (vedi lib/store.js). I secondi di una conversazione vengono "prenotati"
// per intero all'apertura e restituiti per la parte non usata alla fine:
// se la chiusura non arriva mai (batteria, rete), si paga il massimo, mai
// di più.
export const MAX_SESSION_SECONDS = 180;
const MODEL = "gpt-realtime-mini";
const VOICE = "cedar";
const ASSISTANT_NAME = APP.nome;

export class LiveQuotaExceededError extends Error {}
export class LiveNotConfiguredError extends Error {}

function instructions(name) {
  return [
    `Sei ${ASSISTANT_NAME}, l'assistente personale di ${name || "chi ti parla"}. Parli italiano, a voce, in modo naturale e breve: una o due frasi, mai elenchi lunghi.`,
    `Oggi è ${getTodayKey()}.`,
    "Per qualsiasi cosa che riguardi i dati di chi ti parla (task, spese, soldi, salute, calendario, persone, università, abitudini, obiettivi) usa SEMPRE lo strumento chiedi_a_jarvis e racconta a voce il risultato; non inventare mai numeri o fatti.",
    "Prima di usare uno strumento di' brevemente a voce che stai controllando (per esempio \"Controllo subito\" o \"Un attimo\"), perché la risposta può richiedere qualche secondo.",
    "Per registrare qualcosa (una spesa, un task, una nota, un appuntamento) usa lo strumento salva con le parole dell'utente, poi conferma in breve cosa è stato fatto.",
    "Se non capisci bene, chiedi di ripetere. Quando l'utente ha finito o saluta, rispondi con un breve saluto.",
  ].join(" ");
}

const TOOLS = [
  {
    type: "function",
    name: "chiedi_a_jarvis",
    description: "Risponde a una domanda sui dati personali dell'utente (task, spese, soldi, salute, calendario, persone, università, abitudini, obiettivi, ricordi). Passa la domanda in italiano, completa.",
    parameters: { type: "object", properties: { domanda: { type: "string" } }, required: ["domanda"] },
  },
  {
    type: "function",
    name: "salva",
    description: "Registra qualcosa detto dall'utente: una spesa, un task da fare, una nota, un appuntamento. Passa le sue parole, in italiano.",
    parameters: { type: "object", properties: { testo: { type: "string" } }, required: ["testo"] },
  },
];

export async function createLiveSession() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new LiveNotConfiguredError("OPENAI_API_KEY non configurata");

  const used = await readLiveSecondsThisMonth();
  const remaining = LIVE_MONTHLY_SECONDS_CAP - used;
  if (remaining < 20) throw new LiveQuotaExceededError("minuti del mese esauriti");
  const reserved = Math.min(MAX_SESSION_SECONDS, remaining);

  const profile = await readProfile({ light: true }).catch(() => null);
  const res = await fetchT("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 120 },
      session: {
        type: "realtime",
        model: MODEL,
        instructions: instructions(profile?.name),
        tools: TOOLS,
        tool_choice: "auto",
        audio: {
          input: {
            noise_reduction: { type: "near_field" },
            transcription: { model: "gpt-4o-mini-transcribe", language: "it" },
            turn_detection: { type: "semantic_vad", eagerness: "medium" },
          },
          output: { voice: VOICE },
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ha risposto ${res.status}`);
  const data = await res.json();

  // Prenotazione dei secondi: scritta SOLO dopo che il permesso è nato.
  await addLiveSeconds(reserved);
  return { token: data.value, reserved, remainingAfter: remaining - reserved };
}

// Restituisce i secondi prenotati e non usati. `used` arriva dal browser:
// si accetta solo se è tra 0 e quanto prenotato, altrimenti si considera
// tutto usato (nessun rimborso).
export async function finishLiveSession({ reserved, used }) {
  const r = Number(reserved);
  const u = Number(used);
  if (!Number.isFinite(r) || r <= 0 || r > MAX_SESSION_SECONDS) return;
  if (!Number.isFinite(u) || u < 0 || u > r) return;
  await addLiveSeconds(-(r - Math.ceil(u)));
}
