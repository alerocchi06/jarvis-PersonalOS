import nodemailer from "nodemailer";
import Anthropic from "@anthropic-ai/sdk";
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

// Scrive un'email a partire da un argomento in italiano — non la manda,
// solo la compone. L'invio vero passa sempre da sendEmail(), e sempre da
// una conferma esplicita dell'utente (mai automatico).
export async function composeEmailDraft(argomento) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 500,
      ...senzaPensiero(model),
      system:
        'Scrivi email in italiano, chiare e cortesi, né troppo formali né troppo informali — come le scriverebbe una persona vera, non un modello di lettera commerciale. Ricevi cosa deve dire l\'email. Rispondi SOLO in JSON: {"subject": "oggetto breve", "body": "corpo dell\'email, a capo dove serve"}.',
      messages: [{ role: "user", content: argomento }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    if (!parsed || typeof parsed.subject !== "string" || typeof parsed.body !== "string") return null;
    return { subject: parsed.subject.trim(), body: parsed.body.trim() };
  } catch {
    return null;
  }
}

// Un promemoria breve per una persona che ha un debito/credito aperto —
// non un'email, un testo pronto da incollare dove serve (WhatsApp, SMS,
// email...). Jarvis non manda niente a terzi da solo: non ha il loro
// contatto, solo il nome — il testo resta una bozza che l'utente copia e
// manda lui stesso.
export async function composeDebtReminder(persona, saldo) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const importo = Math.abs(saldo).toLocaleString("it-IT");
  // Il messaggio lo scrive e lo manda sempre l'utente a "persona" — la
  // direzione del saldo cambia solo cosa deve dire, mai chi scrive a chi.
  // Senza istruzioni esplicite su questo il modello ha indovinato al
  // contrario (es. "i soldi che mi devi" quando in realtà li deve l'utente).
  const situazione = saldo > 0
    ? `${persona} deve ancora € ${importo} all'utente.`
    : `L'utente deve ancora € ${importo} a ${persona}.`;
  const istruzione = saldo > 0
    ? `Scrivi un messaggio che l'utente manda a ${persona} per ricordargli/le questo conto in sospeso, chiedendo di sistemarlo quando può.`
    : `Scrivi un messaggio che l'utente manda a ${persona} per fargli/le sapere che si ricorda ancora di questo conto in sospeso e vuole sistemarlo lui stesso, senza che sia ${persona} a doverlo richiedere.`;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 200,
      ...senzaPensiero(model),
      system:
        'Scrivi messaggi brevi e informali in italiano, in prima persona come se li scrivesse direttamente l\'utente a un amico o conoscente, su un conto in sospeso tra loro — cordiale, diretto, senza toni da recupero crediti. Un messaggio pronto da incollare così com\'è. Rispondi SOLO in JSON: {"messaggio": "..."}.',
      messages: [{ role: "user", content: `${situazione}\n${istruzione}` }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    if (!parsed || typeof parsed.messaggio !== "string" || !parsed.messaggio.trim()) return null;
    return parsed.messaggio.trim();
  } catch {
    return null;
  }
}

function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

// L'unico punto da cui parte un'email vera — sempre dopo una conferma
// esplicita in chat o in dashboard, mai da una cattura da sola (Parte 6,
// e la regola di sicurezza più in generale: mandare un messaggio per
// conto dell'utente richiede un sì esplicito, ogni volta).
export async function sendEmail({ to, subject, body }) {
  const transport = getTransport();
  if (!transport) {
    throw new Error("email non configurata — aggiungi SMTP_HOST, SMTP_USER, SMTP_PASS (e opzionale SMTP_PORT) in .env.local");
  }
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  await transport.sendMail({ from, to, subject, text: body });
}
