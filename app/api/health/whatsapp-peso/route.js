import { NextResponse } from "next/server";
import { getTodayKey, getTimezone } from "@/lib/date";
import { buildWhatsAppUrl } from "@/lib/booking";

// Il numero del medico vive solo in DOCTOR_WHATSAPP_NUMBER (server), mai nel
// profilo utente né in una risposta al client — stessa idea del promemoria
// debiti in lib/mailer.js: si prepara solo il testo, non si manda nulla da
// soli. Se il numero non è configurato non è un errore dell'utente, è
// semplicemente una funzione non attiva su questa istanza (es. Profilo2, dove
// ognuno ha un medico diverso).
// Serve a sapere se mostrare il campo "peso + Invia al medico": sulle
// istanze senza il numero del medico sarebbe un pulsante che non fa niente.
export async function GET() {
  return NextResponse.json({ enabled: Boolean(process.env.DOCTOR_WHATSAPP_NUMBER) });
}

export async function POST(request) {
  const phone = process.env.DOCTOR_WHATSAPP_NUMBER;
  if (!phone) {
    return NextResponse.json({ error: "numero del medico non configurato" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const weight = Number(body?.weight);
  if (!Number.isFinite(weight) || weight <= 0) {
    return NextResponse.json({ error: "peso non valido" }, { status: 400 });
  }

  const [y, m, d] = getTodayKey().split("-").map(Number);
  const dateLabel = new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    timeZone: getTimezone(),
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));

  const message = `Buongiorno, le invio il mio peso di oggi (${dateLabel}): ${weight} kg`;
  return NextResponse.json({ url: buildWhatsAppUrl(phone, message) });
}
