// Formattazione e controllo puro per inviare le notifiche di Jarvis anche su WhatsApp (gratis dentro la finestra 24h di Meta).
// Provata in tests/whatsappNotifica.test.mjs.
import { soloCifre } from "./whatsappTesti.js";

const MAX_LEN = 3800;
const EMOJI_INIZIO_RE = /^([\p{Extended_Pictographic}\uFE0F\u200D]+)\s*/u;

export function puoInviareWhatsAppNotifica(env = {}) {
  return Boolean(env?.WHATSAPP_TOKEN && env?.WHATSAPP_PHONE_NUMBER_ID && soloCifre(env?.WHATSAPP_MIO_NUMERO));
}

// Compone l'intestazione di una notifica evitando doppi emoji ("🎫 Biglietti · 🎟️ Coldplay")
// e ripetizioni del prefisso ("🌙 La giornata · La giornata, in breve", "🚨 Mail urgente · 2 mail urgenti").
export function componiTitoloNotifica(prefisso = "", titolo = "") {
  const p = String(prefisso || "").trim();
  const t = String(titolo || "").trim();
  if (!p) return t;
  if (!t) return p;

  const pEmoji = p.match(EMOJI_INIZIO_RE)?.[1] || "";
  const pTesto = p.replace(EMOJI_INIZIO_RE, "").trim();
  const tSenzaEmoji = t.replace(EMOJI_INIZIO_RE, "").trim();
  if (!tSenzaEmoji) return p;

  const pNorm = pTesto.toLowerCase();
  const tNorm = tSenzaEmoji.toLowerCase();
  // Se il titolo ripete già il prefisso (es. "La giornata, in breve" o "2 mail urgenti"), teniamo l'emoji del prefisso + il titolo pulito.
  const radicePrefisso = pNorm.replace(/[aeio]$/i, "");
  if (pNorm && (tNorm.startsWith(pNorm) || (radicePrefisso.length >= 6 && tNorm.includes(radicePrefisso)))) {
    return pEmoji ? `${pEmoji} ${tSenzaEmoji}` : tSenzaEmoji;
  }
  return `${p} · ${tSenzaEmoji}`;
}

export function formattaNotificaWhatsApp({ title = "", body = "", testo = "" } = {}) {
  const t = String(title || "").trim();
  const contenuto = String(testo || body || "").trim();
  if (!t && !contenuto) return "";
  let msg = "";
  if (!t) msg = contenuto;
  else if (!contenuto || contenuto.toLowerCase() === t.toLowerCase()) msg = `*${t}*`;
  else msg = `*${t}*\n${contenuto}`;
  return msg.length > MAX_LEN ? `${msg.slice(0, MAX_LEN - 1)}…` : msg;
}
