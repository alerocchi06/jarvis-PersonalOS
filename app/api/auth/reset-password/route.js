import { NextResponse } from "next/server";
import { hashResetCode, hashPassword, timingSafeEqual, createSessionCookieValue, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from "@/lib/auth";
import { improntaDi, dimenticaImpronta } from "@/lib/sessioneImpronta";
import { checkAndConsumePasswordResetAttempt, setDashboardPasswordHash, clearPasswordResetCode } from "@/lib/store";

const REASON_MESSAGES = {
  "nessun-codice": "Nessun codice richiesto — chiedine uno nuovo.",
  scaduto: "Il codice è scaduto — chiedine uno nuovo.",
  "troppi-tentativi": "Troppi tentativi con questo codice — chiedine uno nuovo.",
};

// Pubblica come /api/auth/forgot-password qui accanto — chi arriva qui
// deve dimostrare di conoscere il codice appena mandato su Telegram,
// null altro. Il tetto ai tentativi (RESET_MAX_ATTEMPTS in lib/store.js)
// è la vera difesa contro chi provasse a indovinarlo: 6 cifre a caso
// sarebbero un milione di combinazioni, ma solo 5 tentativi per codice.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!code || newPassword.length < 10) {
    return NextResponse.json({ error: "Codice e nuova password (almeno 10 caratteri) sono obbligatori." }, { status: 400 });
  }

  const attempt = await checkAndConsumePasswordResetAttempt();
  if (!attempt.ok) {
    return NextResponse.json({ error: REASON_MESSAGES[attempt.reason] || "Codice non valido." }, { status: 400 });
  }

  const codeHash = await hashResetCode(code);
  if (!timingSafeEqual(codeHash, attempt.codeHash)) {
    return NextResponse.json({ error: "Codice sbagliato." }, { status: 401 });
  }

  // la password nuova cambia l'impronta: ogni accesso aperto prima (anche quello di chi l'avesse rubato) smette di valere
  const nuovoHash = await hashPassword(newPassword);
  await setDashboardPasswordHash(nuovoHash);
  dimenticaImpronta();
  await clearPasswordResetCode();

  // Chi ha appena dimostrato di conoscere il codice ha già dimostrato chi
  // è — farlo ridigitare la password nuova un'altra volta per entrare
  // sarebbe un passo in più senza motivo.
  const value = await createSessionCookieValue(await improntaDi(nuovoHash));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, value, SESSION_COOKIE_OPTIONS);
  return response;
}
