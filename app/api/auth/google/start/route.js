import { NextResponse } from "next/server";
import { verifySessionCookieValue, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getGoogleAuthUrl, OAUTH_STATE_COOKIE } from "@/lib/gmail";

// /api/auth/* è escluso dal controllo cookie del proxy per costruzione
// (deve restare raggiungibile anche a login non ancora fatto) — questa
// rotta però NON è il login, va protetta da sé: solo chi ha già una
// sessione valida può partire verso il consenso Google, altrimenti
// chiunque conoscesse l'URL potrebbe far scattare il collegamento.
export async function GET(request) {
  try {

    const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!(await verifySessionCookieValue(cookieValue))) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    // Un codice casuale legato a questo browser: la callback accetta solo
    // chi torna con lo stesso codice, così nessuno può far collegare alla
    // tua sessione il consenso Google di un altro account.
    const state = crypto.randomUUID();
    const response = NextResponse.redirect(getGoogleAuthUrl(state));
    response.cookies.set(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/google",
      maxAge: 10 * 60,
    });
    return response;

  } catch (error) {
    console.error("GET /api/auth/google/start fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
