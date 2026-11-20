import { NextResponse } from "next/server";
import { verifyTwilioSignature, decodeState, nextTurn } from "@/lib/phoneCall";

// Bussa Twilio, non la persona: fuori dal cancello (proxy.js) e protetta
// dalla firma di Twilio, che copre anche lo stato nell'URL.
export async function POST(request) {
  const raw = await request.text();
  const params = Object.fromEntries(new URLSearchParams(raw));
  const { search } = new URL(request.url);
  const url = `${(process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "")}/api/phone/turn${search}`;
  if (!verifyTwilioSignature(url, params, request.headers.get("x-twilio-signature"))) {
    return new NextResponse("firma non valida", { status: 403 });
  }
  const state = decodeState(new URL(request.url).searchParams.get("s"));
  if (!state || !state.r) return new NextResponse("stato non valido", { status: 400 });
  try {
    const xml = await nextTurn(state, params.SpeechResult || "");
    return new NextResponse(xml, { headers: { "Content-Type": "text/xml; charset=utf-8" } });
  } catch (error) {
    console.error("POST /api/phone/turn fallita:", error);
    return new NextResponse(
      '<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Bianca-Neural" language="it-IT">Mi scusi, un problema tecnico. Buonasera.</Say><Hangup/></Response>',
      { headers: { "Content-Type": "text/xml; charset=utf-8" } }
    );
  }
}
