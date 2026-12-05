// Solo server. Telefonate ai ristoranti con Twilio, senza WebSocket (su
// Vercel non ci sono): ogni battuta è una richiesta HTTP. Twilio chiama
// il ristorante, riconosce la voce (<Gather speech>) e ci manda il testo;
// qui decidiamo cosa rispondere e Twilio lo legge con una voce italiana
// (<Say>). Niente stato sul server: la conversazione viaggia nell'URL,
// firmato da Twilio (X-Twilio-Signature) quindi non falsificabile.
//
// Spenta finché TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_PHONE_NUMBER
// non sono configurate. Il modello è chiamato solo DURANTE una chiamata
// che la persona ha confermato a mano — mai al caricamento di una pagina.
import crypto from "crypto";
import Anthropic from "@anthropic-ai/sdk";
import { sendPush } from "@/lib/push";
import { fetchT } from "@/lib/fetchTimeout";
import { MODELLO_HAIKU, senzaPensiero } from "./modelliClaude.js";

const MAX_TURNS = 10;
const VOICE = "Polly.Bianca-Neural";
const DEFAULT_MODEL = MODELLO_HAIKU;
const TZ = process.env.USER_TIMEZONE || "Europe/Rome";

export function phoneCallConfigured() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER);
}

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

export function encodeState(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}

export function decodeState(s) {
  try {
    return JSON.parse(Buffer.from(String(s || ""), "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

// Twilio firma URL + parametri POST ordinati con l'Auth Token (HMAC-SHA1).
export function verifyTwilioSignature(url, params, signature) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = crypto.createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function whenLabel(dateTime) {
  const d = new Date(dateTime);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("it-IT", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  const time = d.toLocaleTimeString("it-IT", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  return `${day} alle ${time}`;
}

export async function startBookingCall({ restaurantName, phone, partySize, dateTime, customerName, customerPhone, notes }) {
  if (!phoneCallConfigured()) throw new Error("telefonate non configurate");
  const state = {
    r: restaurantName,
    p: partySize || 2,
    d: dateTime,
    c: customerName || "",
    f: customerPhone || "",
    n: notes || "",
    h: [],
    t: 0,
  };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const body = new URLSearchParams({
    To: phone,
    From: process.env.TWILIO_PHONE_NUMBER,
    Url: `${appUrl()}/api/phone/turn?s=${encodeState(state)}`,
    Method: "POST",
    StatusCallback: `${appUrl()}/api/phone/status?s=${encodeState({ r: restaurantName })}`,
    StatusCallbackMethod: "POST",
    Timeout: "40",
  });
  const res = await fetchT(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Twilio ha risposto ${res.status}`);
  return json.sid;
}

function systemPrompt(state) {
  return `Stai telefonando a un ristorante italiano, a voce, per conto di ${state.c || "un cliente"}, per prenotare un tavolo. Sei un assistente virtuale e lo hai già detto all'inizio della chiamata.

Dati della prenotazione: ristorante "${state.r}", ${state.p} ${state.p === 1 ? "persona" : "persone"}, ${whenLabel(state.d)}${state.c ? `, a nome ${state.c}` : ""}.${state.n ? ` Richieste: ${state.n}.` : ""}${state.f ? ` Se chiedono un recapito: ${state.f}.` : ""}

Regole:
- Parla in italiano, cortese, frasi brevissime (si ascolta, non si legge), una domanda alla volta.
- Non inventare nulla: niente dati di carte, indirizzi, allergie o richieste che non ti sono stati dati.
- Se confermano il tavolo in modo chiaro (esito confermata): ringrazia, ripeti in breve data, ora e persone e chiudi, senza chiedere un'altra conferma. Se la conferma è ambigua, chiedi una sola volta.
- Se propongono un altro orario o giorno: NON accettare. Ringrazia, di' che ne parli con ${state.c || "il cliente"} e che farà sapere lui, e chiudi.
- Se non c'è posto, o non prenotano al telefono: ringrazia e chiudi.
- Se non capisci, chiedi di ripetere una volta; se continua a non essere chiaro, chiudi cortesemente.

Rispondi SOLO con JSON: {"say":"cosa dici ora","esito":"in_corso|confermata|alternativa|rifiutata|non_chiaro","riepilogo":"una frase per il cliente su com'è andata (solo quando esito non è in_corso)"}`;
}

async function askModel(state) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { say: "Mi scusi, ho un problema tecnico. La richiamerà il cliente. Buonasera.", esito: "non_chiaro", riepilogo: "Problema tecnico: chiave del modello mancante." };
  const messages = [{ role: "user", content: "(la chiamata è iniziata, il ristorante ha risposto)" }];
  for (const m of state.h) messages.push({ role: m.r === "a" ? "assistant" : "user", content: m.t });
  // L'ultimo messaggio deve essere dell'altro: in questo punto è del ristorante.
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const response = await client.messages.create({
      model: process.env.PHONE_CALL_MODEL || DEFAULT_MODEL,
      ...senzaPensiero(process.env.PHONE_CALL_MODEL || DEFAULT_MODEL),   // Haiku 5.5 ragiona di serie: in telefono ogni secondo conta
      max_tokens: 300,
      system: systemPrompt(state),
      messages,
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const match = text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : text);
    if (typeof parsed.say !== "string" || !parsed.say.trim()) throw new Error("risposta vuota");
    return {
      say: parsed.say.trim(),
      esito: ["in_corso", "confermata", "alternativa", "rifiutata", "non_chiaro"].includes(parsed.esito) ? parsed.esito : "in_corso",
      riepilogo: typeof parsed.riepilogo === "string" ? parsed.riepilogo : "",
    };
  } catch {
    return { say: "Mi scusi, la linea non è chiara. La richiamerà il cliente. Grazie e buonasera.", esito: "non_chiaro", riepilogo: "La conversazione non è stata chiara." };
  }
}

const ESITO_ICON = { confermata: "✅", alternativa: "🔁", rifiutata: "❌", non_chiaro: "⚠️" };

async function notifyOutcome(state, esito, riepilogo) {
  const label = esito === "confermata" ? "Prenotazione confermata" : esito === "alternativa" ? "Propongono un'alternativa" : esito === "rifiutata" ? "Non prenotabile" : "Chiamata non conclusa";
  await sendPush({
    title: `${ESITO_ICON[esito] || "📞"} ${state.r} — ${label}`,
    body: riepilogo || `${state.p} persone, ${whenLabel(state.d)}`,
    url: `${appUrl()}/?screen=home`,
    tag: "phone-call",
  }).catch(() => {});
}

function gather(url, say) {
  return `<Gather input="speech" language="it-IT" speechTimeout="auto" speechModel="phone_call" enhanced="true" action="${esc(url)}" method="POST"><Say voice="${VOICE}" language="it-IT">${esc(say)}</Say></Gather><Redirect method="POST">${esc(url)}</Redirect>`;
}

// Una battuta: legge cosa ha detto il ristorante, decide, risponde.
export async function nextTurn(state, speech) {
  const keep = (h) => h.slice(-6);
  const turnUrl = (s) => `${appUrl()}/api/phone/turn?s=${encodeState(s)}`;

  if (state.t === 0 && !speech) {
    const opening = `Buonasera, sono l'assistente virtuale di ${state.c || "un cliente"}. Vorrei prenotare un tavolo per ${state.p} ${state.p === 1 ? "persona" : "persone"}, ${whenLabel(state.d)}. È possibile?`;
    const next = { ...state, t: 1, h: [{ r: "a", t: opening }] };
    return `<?xml version="1.0" encoding="UTF-8"?><Response>${gather(turnUrl(next), opening)}</Response>`;
  }

  const heard = (speech || "").trim() || "(silenzio, nessuna risposta)";
  const withHeard = { ...state, h: keep([...state.h, { r: "u", t: heard }]) };

  if (state.t >= MAX_TURNS) {
    await notifyOutcome(state, "non_chiaro", "La telefonata è andata troppo a lungo senza una conferma.");
    return `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="${VOICE}" language="it-IT">La ringrazio, la richiamerà il cliente. Buonasera.</Say><Hangup/></Response>`;
  }

  const answer = await askModel(withHeard);
  if (answer.esito !== "in_corso") {
    await notifyOutcome(state, answer.esito, answer.riepilogo);
    return `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="${VOICE}" language="it-IT">${esc(answer.say)}</Say><Hangup/></Response>`;
  }
  const next = { ...withHeard, t: state.t + 1, h: keep([...withHeard.h, { r: "a", t: answer.say }]) };
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${gather(turnUrl(next), answer.say)}</Response>`;
}

export async function notifyCallEnded(state, status) {
  if (!["no-answer", "busy", "failed", "canceled"].includes(status)) return;
  const why = status === "no-answer" ? "non ha risposto" : status === "busy" ? "era occupato" : "non è stato raggiungibile";
  await sendPush({
    title: `📞 ${state?.r || "Ristorante"}`,
    body: `Il locale ${why}. Riprova più tardi o chiama tu.`,
    url: `${appUrl()}/?screen=home`,
    tag: "phone-call",
  }).catch(() => {});
}
