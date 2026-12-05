// Jarvis su WhatsApp, strada Twilio (5 dic 2026: Meta non mandava l'SMS per verificare l'account sviluppatore). La parte che parla
// con Twilio. Le variabili, tutte su Vercel, mai nel codice:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN   le chiavi dell'account Twilio (le stesse che servirebbero per le telefonate)
//   TWILIO_WHATSAPP_FROM                    il numero WhatsApp di Twilio; se manca, quello della sandbox (+1 415 523 8886)
//   WHATSAPP_MIO_NUMERO                     il tuo numero (solo a te risponde), uguale alla strada Meta
// Parte pura in lib/whatsappTesti.js, giro in lib/whatsappGiro.js, rotta in app/api/whatsapp/webhook/twilio/route.js. Guida: docs/whatsapp.md.
import { fetchT } from "@/lib/fetchTimeout";
import { pezziTwilio, indirizzoDiTwilio, soloCifre } from "@/lib/whatsappTesti";

const SANDBOX = "+14155238886";
const sid = () => process.env.TWILIO_ACCOUNT_SID;
const auth = () => ({ Authorization: `Basic ${Buffer.from(`${sid()}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}` });

export const twilioWhatsappConfigurato = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);

/** Manda un testo a un numero (solo cifre, col prefisso: 39…); se è lungo, in più messaggi. */
export async function inviaTestoTwilio(a, testo) {
  const da = `whatsapp:+${soloCifre(process.env.TWILIO_WHATSAPP_FROM || SANDBOX)}`;
  for (const pezzo of pezziTwilio(testo)) {
    const r = await fetchT(`https://api.twilio.com/2010-04-01/Accounts/${sid()}/Messages.json`, {
      method: "POST",
      headers: { ...auth(), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ From: da, To: `whatsapp:+${soloCifre(a)}`, Body: pezzo }),
    });
    if (!r.ok) throw new Error(`invio WhatsApp (Twilio) fallito: ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
}

const MAX_BYTE = 20 * 1024 * 1024;   // come la strada Meta: sotto il tetto della trascrizione

/** Scarica un vocale. Le chiavi vanno solo a api.twilio.com; il rimando al file vero non le porta (fetch le toglie cambiando sito). */
export async function scaricaMediaTwilio(url) {
  if (!indirizzoDiTwilio(url)) throw new Error("media WhatsApp: indirizzo di download non di Twilio");
  const file = await fetchT(url, { headers: auth() });
  if (!file.ok) throw new Error(`download WhatsApp (Twilio) fallito: ${file.status}`);
  if (Number(file.headers.get("content-length")) > MAX_BYTE) throw new Error("vocale troppo lungo");
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_BYTE) throw new Error("vocale troppo lungo");
  return buffer;
}
