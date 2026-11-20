import { NextResponse } from "next/server";
import { verifySessionCookieValue, SESSION_COOKIE_NAME, timingSafeEqual } from "@/lib/auth";
import { exchangeCodeForTokens, getGmailAddress, OAUTH_STATE_COOKIE } from "@/lib/gmail";
import { saveGoogleAuth } from "@/lib/store";

// Stessa protezione di /api/auth/google/start — vedi il commento lì.
export async function GET(request) {
  const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifySessionCookieValue(cookieValue))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { searchParams } = request.nextUrl;
  const error = searchParams.get("error");
  const code = searchParams.get("code");

  const expectedState = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  const returnedState = searchParams.get("state");
  if (!expectedState || !returnedState || !timingSafeEqual(returnedState, expectedState)) {
    const response = NextResponse.redirect(new URL("/?screen=settings&googleAuth=error", request.url));
    response.cookies.delete({ name: OAUTH_STATE_COOKIE, path: "/api/auth/google" });
    return response;
  }

  // "access_denied" è la risposta normale a chi clicca Annulla nella
  // schermata di consenso Google, non un errore da segnalare come tale.
  if (error || !code) {
    return NextResponse.redirect(new URL(`/?screen=settings&googleAuth=${error ? "denied" : "error"}`, request.url));
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    const email = await getGmailAddress(tokens.access_token);
    await saveGoogleAuth({ refreshToken: tokens.refresh_token, email });
    const ok = NextResponse.redirect(new URL("/?screen=settings&googleAuth=ok", request.url));
    ok.cookies.delete({ name: OAUTH_STATE_COOKIE, path: "/api/auth/google" });
    return ok;
  } catch (err) {
    console.error("collegamento Google fallito:", err);
    return NextResponse.redirect(new URL("/?screen=settings&googleAuth=error", request.url));
  }
}
