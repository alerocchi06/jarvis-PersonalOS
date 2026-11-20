import { NextResponse } from "next/server";
import { verifyTwilioSignature, decodeState, notifyCallEnded } from "@/lib/phoneCall";

// Esito tecnico della chiamata (nessuna risposta, occupato...) — l'esito
// della prenotazione lo manda già /api/phone/turn quando la conversazione finisce.
export async function POST(request) {
  const raw = await request.text();
  const params = Object.fromEntries(new URLSearchParams(raw));
  const { search } = new URL(request.url);
  const url = `${(process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "")}/api/phone/status${search}`;
  if (!verifyTwilioSignature(url, params, request.headers.get("x-twilio-signature"))) {
    return new NextResponse("firma non valida", { status: 403 });
  }
  const state = decodeState(new URL(request.url).searchParams.get("s"));
  await notifyCallEnded(state, params.CallStatus);
  return new NextResponse("ok");
}
