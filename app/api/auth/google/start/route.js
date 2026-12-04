import { NextResponse } from "next/server";
import { verifySessionCookieValue, SESSION_COOKIE_NAME } from "@/lib/auth";
import { improntaAttuale } from "@/lib/sessioneImpronta";
import { getGoogleAuthUrl, OAUTH_STATE_COOKIE, ADD_ACCOUNT_COOKIE } from "@/lib/gmail";

// /api/auth/* è escluso dal controllo cookie del proxy per costruzione
// (deve restare raggiungibile anche a login non ancora fatto) — questa
// rotta però NON è il login, va protetta da sé: solo chi ha già una
// sessione valida può partire verso il consenso Google, altrimenti
// chiunque conoscesse l'URL potrebbe far scattare il collegamento.
export async function GET(request) {
  try {

    const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!(await verifySessionCookieValue(cookieValue, await improntaAttuale()))) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    // Un codice casuale legato a questo browser: la callback accetta solo
    // chi torna con lo stesso codice, così nessuno può far collegare alla
    // tua sessione il consenso Google di un altro account.
    const state = crypto.randomUUID();
    // ?aggiungi=1 (dic 2026): collega un'ALTRA casella (es. quella del Ateneo) invece di sostituire la Gmail principale
    const aggiungi = request.nextUrl.searchParams.get("aggiungi") === "1";
    const response = NextResponse.redirect(getGoogleAuthUrl(state, { scegliAccount: aggiungi }));
    const opzioni = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 10 * 60 };
    if (aggiungi) response.cookies.set(ADD_ACCOUNT_COOKIE, "1", opzioni);
    else response.cookies.delete({ name: ADD_ACCOUNT_COOKIE, path: "/api/auth/google" });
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
