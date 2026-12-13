import { NextResponse, after } from "next/server";
import { firmaTwilioValida, messaggioTwilio, soloCifre } from "@/lib/whatsappTesti";
import { inviaTestoTwilio, scaricaMediaTwilio, twilioWhatsappConfigurato } from "@/lib/whatsappTwilio";
import { gestisciMessaggio } from "@/lib/whatsappGiro";

export const maxDuration = 60;

// Jarvis su WhatsApp, strada Twilio (5 dic 2026). Come la strada Meta (../route.js) resta fuori dal login (proxy.js, sotto
// /api/whatsapp/webhook) e si protegge da sé:
//  1. ogni chiamata deve avere la firma di Twilio (X-Twilio-Signature con TWILIO_AUTH_TOKEN), calcolata sull'indirizzo chiamato;
//  2. risponde SOLO al tuo numero (WHATSAPP_MIO_NUMERO): nella sandbox può entrare chiunque conosca la parola del "join",
//     e chi non sei tu viene ignorato in silenzio.
// Si risponde a Twilio subito (una risposta vuota) e si lavora dopo (after), mandando le risposte con l'API dei messaggi.

const VUOTA = () => new NextResponse("<Response></Response>", { status: 200, headers: { "Content-Type": "text/xml" } });
const visti = new Set();

/** Gli indirizzi che Twilio può aver firmato: quello pubblico dell'app e quello con cui la richiesta è arrivata davvero. */
function indirizziPossibili(request) {
  const u = new URL(request.url);
  const coda = `${u.pathname}${u.search}`;
  const pubblico = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  const arrivato = `${request.headers.get("x-forwarded-proto") || "https"}://${request.headers.get("x-forwarded-host") || request.headers.get("host") || u.host}`;
  return [...new Set([pubblico, arrivato].filter(Boolean).map((b) => b + coda))];
}

export async function POST(request) {
  let parametri;
  try { parametri = new URLSearchParams(await request.text()); } catch { return VUOTA(); }
  const firma = request.headers.get("x-twilio-signature");
  if (!indirizziPossibili(request).some((u) => firmaTwilioValida(u, parametri, firma, process.env.TWILIO_AUTH_TOKEN))) {
    console.warn("WhatsApp (Twilio): firma non valida — controlla NEXT_PUBLIC_APP_URL e l'indirizzo incollato in Twilio");
    return VUOTA();
  }
  const m = messaggioTwilio(parametri);
  const mio = soloCifre(process.env.WHATSAPP_MIO_NUMERO);
  if (!m || !mio || m.da !== mio || visti.has(m.id) || !twilioWhatsappConfigurato()) return VUOTA();
  visti.add(m.id);
  while (visti.size > 500) visti.delete(visti.values().next().value);
  const invia = (t) => inviaTestoTwilio(m.da, t);
  after(async () => {
    try {
      await gestisciMessaggio(m, {
        invia,
        scaricaAudio: (x) => scaricaMediaTwilio(x.mediaUrl),
        scaricaImmagine: async (x) => ({ buffer: await scaricaMediaTwilio(x.mediaUrl), tipo: x.mimeType || "image/jpeg" }),
      });
    }
    catch (error) {
      console.error("WhatsApp (Twilio): messaggio non gestito:", error?.message || error);
      await invia("⚠️ Qualcosa è andato storto — riprova.").catch(() => {});
    }
  });
  return VUOTA();
}
