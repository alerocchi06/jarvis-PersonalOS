import { NextResponse } from "next/server";
import { verifySessionCookieValue, SESSION_COOKIE_NAME } from "@/lib/auth";
import { improntaAttuale } from "@/lib/sessioneImpronta";
import { readTicketAlertsConfig } from "@/lib/store";
import { getAccessToken } from "@/lib/gmail";

// Il collegamento a Google funziona davvero? (27 nov 2026) "Connesso" in Impostazioni guardava solo se il permesso era
// salvato: scaduto o revocato, restava "Connesso" mentre la posta del mattino diceva di ricollegare. Qui si chiede a
// Google un accesso nuovo (nessuna mail letta) e si risponde { valido }. La chiama ScreenSettings quando apri Collegamenti.
// Stessa protezione di start/callback/disconnect (/api/auth/* è fuori dal controllo del proxy).
export async function GET(request) {
  const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifySessionCookieValue(cookieValue, await improntaAttuale()))) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  try {
    const config = await readTicketAlertsConfig();
    if (!config.refreshToken) return NextResponse.json({ collegato: false, valido: false });
    await getAccessToken(config.refreshToken);
    return NextResponse.json({ collegato: true, valido: true });
  } catch (error) {
    // Solo "invalid_grant" vuol dire scaduto; un errore passeggero non deve far dire "ricollega".
    if (error?.scaduto) return NextResponse.json({ collegato: true, valido: false });
    console.error("GET /api/auth/google/stato:", error);
    return NextResponse.json({ error: "controllo non riuscito" }, { status: 502 });
  }
}
