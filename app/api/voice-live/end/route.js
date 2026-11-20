import { NextResponse } from "next/server";
import { finishLiveSession } from "@/lib/voiceLive";

export async function POST(request) {
  const body = await request.json().catch(() => null);
  try {
    await finishLiveSession({ reserved: body?.reserved, used: body?.used });
  } catch (error) {
    console.error("voice-live/end fallita:", error);
  }
  return NextResponse.json({ ok: true });
}
