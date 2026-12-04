import { NextResponse } from "next/server";
import { verifySessionCookieValue, SESSION_COOKIE_NAME } from "@/lib/auth";
import { improntaAttuale } from "@/lib/sessioneImpronta";
import { disconnectGoogleAuth, readProfile } from "@/lib/store";

// Stessa protezione di start/callback — vedi il commento in
// /api/auth/google/start (/api/auth/* è escluso dal controllo del proxy).
export async function POST(request) {
  try {

    const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!(await verifySessionCookieValue(cookieValue, await improntaAttuale()))) {
      return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
    }
    await disconnectGoogleAuth();
    const profile = await readProfile();
    return NextResponse.json({ profile });

  } catch (error) {
    console.error("POST /api/auth/google/disconnect fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
