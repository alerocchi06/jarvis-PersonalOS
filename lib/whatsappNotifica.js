// Formattazione e controllo puro per inviare le notifiche di Jarvis anche su WhatsApp (gratis dentro la finestra 24h di Meta).
// Provata in tests/whatsappNotifica.test.mjs.
import { soloCifre } from "./whatsappTesti.js";

const MAX_LEN = 1400;

export function puoInviareWhatsAppNotifica(env = {}) {
  return Boolean(env?.WHATSAPP_TOKEN && env?.WHATSAPP_PHONE_NUMBER_ID && soloCifre(env?.WHATSAPP_MIO_NUMERO));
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
