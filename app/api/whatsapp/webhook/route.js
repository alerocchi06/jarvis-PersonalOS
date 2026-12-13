import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "@/lib/auth";
import { firmaValida, messaggiDi, soloCifre } from "@/lib/whatsappTesti";
import { inviaAudio, inviaTesto, scaricaMedia, whatsappConfigurato } from "@/lib/whatsapp";
import { gestisciMessaggio } from "@/lib/whatsappGiro";

export const maxDuration = 60;

// Jarvis su WhatsApp (dic 2026). Resta fuori dal cancello del login (proxy.js: Meta non conosce la password) e si protegge da sé:
//  1. ogni chiamata deve avere la firma di Meta (WHATSAPP_APP_SECRET, lib/whatsappTesti.js firmaValida);
//  2. risponde SOLO al tuo numero (WHATSAPP_MIO_NUMERO): chiunque altro scriva al numero di Jarvis viene ignorato in silenzio.
// Si risponde a Meta subito (200) e si lavora dopo (after): così Meta non rimanda lo stesso messaggio, e un vocale non finisce
// salvato due volte. Il giro del messaggio sta in lib/whatsappGiro.js (lo stesso per la strada Twilio, ./twilio/route.js).

// GET: la verifica che Meta fa una volta quando colleghi l'indirizzo (WHATSAPP_VERIFY_TOKEN è una parola scelta da te).
export async function GET(request) {
  const p = new URL(request.url).searchParams;
  if (p.get("hub.mode") === "subscribe" && process.env.WHATSAPP_VERIFY_TOKEN && timingSafeEqual(p.get("hub.verify_token") || "", process.env.WHATSAPP_VERIFY_TOKEN)) {
    return new NextResponse(p.get("hub.challenge") || "", { status: 200 });
  }
  return new NextResponse("no", { status: 403 });
}

const visti = new Set();   // gli id già gestiti da questa istanza (una ripetizione ravvicinata di Meta non conta due volte)

export async function POST(request) {
  const grezzo = await request.text();
  if (!firmaValida(grezzo, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return NextResponse.json({ ok: true });   // non è Meta: niente da spiegare a chi bussa
  }
  const mio = soloCifre(process.env.WHATSAPP_MIO_NUMERO);
  let corpo = null;
  try { corpo = JSON.parse(grezzo); } catch { return NextResponse.json({ ok: true }); }
  const adesso = Date.now();
  const da_fare = messaggiDi(corpo).filter((m) => mio && m.da === mio && !visti.has(m.id) && (!m.quando || adesso - m.quando < 10 * 60 * 1000));
  for (const m of da_fare) visti.add(m.id);
  while (visti.size > 500) visti.delete(visti.values().next().value);
  if (da_fare.length && whatsappConfigurato()) {
    after(async () => {
      for (const m of da_fare) {
        try {
          await gestisciMessaggio(m, {
            invia: (t) => inviaTesto(m.da, t),
            inviaAudio: (buf, mime) => inviaAudio(m.da, buf, mime),
            scaricaAudio: async (x) => (await scaricaMedia(x.mediaId)).buffer,
            scaricaImmagine: async (x) => scaricaMedia(x.mediaId),
          });
        }
        catch (error) {
          console.error("WhatsApp: messaggio non gestito:", error?.message || error);
          await inviaTesto(m.da, "⚠️ Qualcosa è andato storto — riprova.").catch(() => {});
        }
      }
    });
  }
  return NextResponse.json({ ok: true });
}
