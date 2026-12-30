import { NextResponse } from "next/server";
import { sendMessage } from "@/lib/telegram";
import { inviaNotificaWhatsApp } from "@/lib/whatsapp";
import { puoInviareWhatsAppNotifica } from "@/lib/whatsappNotifica";

// Inoltra una risposta di Jarvis su WhatsApp e/o Telegram con un tocco (dietro login).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const testo = typeof body?.testo === "string" ? body.testo.trim().slice(0, 3800) : "";
  if (!testo) return NextResponse.json({ error: "testo mancante" }, { status: 400 });

  const titolo = typeof body?.titolo === "string" && body.titolo.trim()
    ? body.titolo.trim().slice(0, 80)
    : "Risposta Jarvis";
  const canale = body?.canale === "telegram" || body?.canale === "whatsapp" ? body.canale : "auto";

  const puoTg = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_USER_ID);
  const puoWa = puoInviareWhatsAppNotifica(process.env);
  const inviati = [];
  let tentato = false;

  if ((canale === "whatsapp" || canale === "auto") && puoWa) {
    try {
      tentato = true;
      const esito = await inviaNotificaWhatsApp({ title: titolo, body: testo.slice(0, 90), testo });
      if (esito?.ok === true) inviati.push("whatsapp");
    } catch (error) {
      console.error("inoltra whatsapp fallito:", error);
    }
  }

  if ((canale === "telegram" || (canale === "auto" && inviati.length === 0)) && puoTg) {
    try {
      tentato = true;
      const id = await sendMessage(process.env.TELEGRAM_USER_ID, `${titolo}\n\n${testo}`.slice(0, 4000));
      if (id != null) inviati.push("telegram");
    } catch (error) {
      console.error("inoltra telegram fallito:", error);
    }
  }

  if (inviati.length === 0) {
    if (tentato) return NextResponse.json({ error: "Invio non confermato dal servizio" }, { status: 502 });
    return NextResponse.json({ error: "nessun canale configurato" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, canali: inviati });
}
