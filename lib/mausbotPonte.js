// Ponte puro fra Jarvis (Casa Pixel, Modalità Jarvis, WhatsApp) e i bot reali di OpenMausBot sul Mac.
// Nessuna rete, nessun database, nessun orologio. Provato in tests/mausbotPonte.test.mjs.
import { looksHealth } from "./finanza.js";

export const BOT_MAC_PREDEFINITI = [
  { nome: "Archimede", ruolo: "Tutor Ateneo", stanza: "universita", icona: "🎓" },
  { nome: "Clover", ruolo: "Regista settimana", stanza: "pianificatore", icona: "🗓️" },
  { nome: "Ivy", ruolo: "Viaggi e acquisti", stanza: "ricerca", icona: "🧭" },
  { nome: "Kiwi", ruolo: "Contratti e clausole", stanza: "interessi", icona: "⚖️" },
  { nome: "Einstein", ruolo: "Creatore di bot", stanza: "generale", icona: "⚡" },
  { nome: "MausBot", ruolo: "Capo dello staff", stanza: "generale", icona: "🤖" },
];

const STANZE = Object.fromEntries(BOT_MAC_PREDEFINITI.map((b) => [b.nome.toLowerCase(), b.stanza]));
const PRIVATO_SOLDI = /\b(patrimonio|quanto ho speso|le mie spese|spese di oggi|spese del mese|mio saldo|conto corrente|banca|iban|carta di credito|pin|password|stipendio|miei debiti)\b/i;

export const MAC_HEARTBEAT_TTL_MS = 2 * 60 * 1000;
export const MAUSBOT_JOB_TTL_MS = 24 * 60 * 60 * 1000;

export function stanzaPerBot(nome) {
  return STANZE[String(nome || "").trim().toLowerCase()] || "generale";
}

export function eDatoPrivatoPerBotMac(testo) {
  const t = String(testo || "");
  return looksHealth(t) || PRIVATO_SOLDI.test(t);
}

/**
 * Riconosce se una frase si rivolge a un bot di OpenMausBot (es. "Ivy cercami un volo...", "@Archimede: spiega...").
 * Ritorna { bot, testo, sensibile } oppure null.
 */
export function estraiRichiestaBot(raw, nomi = null) {
  const t = String(raw || "").trim();
  if (!t) return null;
  const elenco = Array.isArray(nomi) && nomi.length ? nomi : BOT_MAC_PREDEFINITI.map((b) => b.nome);
  const byLower = new Map(elenco.map((n) => [String(n).toLowerCase(), String(n)]));
  const m = /^@?([a-zA-ZÀ-ÿ0-9_-]{2,24})[\s,:;-]+([\s\S]+)$/.exec(t);
  if (!m) return null;
  const canonico = byLower.get(m[1].toLowerCase());
  if (!canonico) return null;
  const testo = m[2].trim().slice(0, 1500);
  if (!testo) return null;
  return { bot: canonico, testo, sensibile: eDatoPrivatoPerBotMac(testo) };
}

export function codificaRichiestaBot({ bot, testo, fonte = "jarvis" } = {}) {
  const b = String(bot || "").trim().slice(0, 40);
  const t = String(testo || "").trim().slice(0, 1500);
  const f = fonte === "whatsapp" ? "whatsapp" : "jarvis";
  return JSON.stringify({ bot: b, testo: t, fonte: f });
}

export function decodificaRichiestaBot(argomento) {
  if (typeof argomento !== "string" || !argomento.trim()) return null;
  try {
    const o = JSON.parse(argomento);
    const bot = typeof o?.bot === "string" ? o.bot.trim().slice(0, 40) : "";
    const testo = typeof o?.testo === "string" ? o.testo.trim().slice(0, 1500) : "";
    if (!bot || !testo) return null;
    return { bot, testo, fonte: o?.fonte === "whatsapp" ? "whatsapp" : "jarvis" };
  } catch {
    return null;
  }
}

export function statoMacLive(stato, now = Date.now()) {
  const ts = stato?.aggiornatoAt ? Date.parse(stato.aggiornatoAt) : NaN;
  const vivo = !Number.isNaN(ts) && now - ts <= MAC_HEARTBEAT_TTL_MS;
  const bots = Array.isArray(stato?.bots) && stato.bots.length ? stato.bots : BOT_MAC_PREDEFINITI;
  const docs = Array.isArray(stato?.docs) ? stato.docs.slice(0, 60) : [];
  return {
    macAcceso: vivo,
    openmausbotAperto: vivo && stato?.openmausbotAperto === true,
    occupato: vivo && typeof stato?.occupato === "string" && stato.occupato ? stato.occupato : null,
    aggiornatoAt: stato?.aggiornatoAt || null,
    bots,
    docs,
  };
}

// Gli errori del processo possono contenere il comando completo, inclusi gli estratti dei file.
export function erroreBotMac(nome, risultato) {
  for (const riga of String(risultato.stdout || "").split("\n")) {
    if (!riga.trimStart().startsWith("{")) continue;
    try {
      const evento = JSON.parse(riga);
      if (evento?.type === "error" && /DEGRADED function cannot be invoked/i.test(evento.error?.data?.message || evento.error?.message || "")) {
        return "Il modello di " + nome + " è temporaneamente indisponibile. Riprova più tardi.";
      }
    } catch { /* Una riga incompleta non deve finire nella risposta. */ }
  }
  return risultato.ok ? nome + " ha risposto senza testo. Riprova tra poco." : nome + " non è riuscito a rispondere. Riprova tra poco.";
}
