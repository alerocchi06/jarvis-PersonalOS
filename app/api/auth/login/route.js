import { NextResponse } from "next/server";
import { createSessionCookieValue, timingSafeEqual, verifyPassword, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from "@/lib/auth";
import { improntaDi } from "@/lib/sessioneImpronta";
import { countRecentLoginFailures, recordLoginFailure, clearLoginAttempt, readDashboardPasswordHash } from "@/lib/store";

// Oltre questa soglia di password sbagliate in 15 minuti si risponde 429
// senza nemmeno confrontare: una sola password per tutta l'app, esposta
// su internet, non può lasciare tentativi illimitati. Dieci bastano a
// chi sbaglia a digitare, non a chi prova un dizionario. Il conteggio
// vive su una tabella (migration 031), non in memoria: serverless.
const MAX_FAILURES = 10;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";

  // Il tentativo si registra PRIMA di confrontare e si toglie solo se era
  // giusto: così mille richieste in parallelo si contano tutte, invece di
  // leggere "0 fallimenti" insieme prima che una sola abbia scritto.
  const attemptId = await recordLoginFailure();
  if ((await countRecentLoginFailures()) > MAX_FAILURES) {
    // Respinto dal freno: non deve allungare il blocco a chi aspetta.
    await clearLoginAttempt(attemptId);
    return NextResponse.json({ error: "troppi tentativi — riprova tra un quarto d'ora" }, { status: 429 });
  }

  // Se la password è mai stata reimpostata (vedi reset-password) vale
  // quella salvata nel database — DASHBOARD_PASSWORD resta solo il
  // valore di partenza, finché nessuno la cambia mai (migration 054).
  const storedHash = await readDashboardPasswordHash();
  const valid = storedHash
    ? await verifyPassword(password, storedHash)
    : Boolean(password) && Boolean(process.env.DASHBOARD_PASSWORD) && timingSafeEqual(password, process.env.DASHBOARD_PASSWORD);

  if (!valid) {
    return NextResponse.json({ error: "password errata" }, { status: 401 });
  }
  // Password giusta: il tentativo non conta come fallimento.
  await clearLoginAttempt(attemptId);

  const value = await createSessionCookieValue(await improntaDi(storedHash));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, value, SESSION_COOKIE_OPTIONS);
  return response;
}
