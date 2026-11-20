import { NextResponse } from "next/server";
import { createLiveSession, LiveQuotaExceededError, LiveNotConfiguredError } from "@/lib/voiceLive";

export async function POST() {
  try {
    const session = await createLiveSession();
    return NextResponse.json(session, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof LiveQuotaExceededError) {
      return NextResponse.json({ error: "minuti del mese esauriti" }, { status: 429 });
    }
    if (error instanceof LiveNotConfiguredError) {
      return NextResponse.json({ error: "non attiva" }, { status: 503 });
    }
    console.error("voice-live/session fallita:", error);
    return NextResponse.json({ error: "non riesco ad avviare la conversazione" }, { status: 500 });
  }
}
