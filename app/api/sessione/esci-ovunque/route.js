import { NextResponse } from "next/server";
import { createSessionCookieValue, timingSafeEqual, verifyPassword, hashPassword, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from "@/lib/auth";
import { improntaDi, dimenticaImpronta } from "@/lib/sessioneImpronta";
import { countRecentLoginFailures, recordLoginFailure, clearLoginAttempt, readDashboardPasswordHash, setDashboardPasswordHash } from "@/lib/store";

// "Esci da tutti i dispositivi" (dic 2026, Impostazioni → Profilo). Chiede la password (chi ha solo un cookie rubato non deve poter
// chiudere fuori te), poi la ri-salva con un sale nuovo: la password resta la stessa, ma l'impronta nel cookie (lib/sessioneImpronta.js)
// cambia, e ogni altro accesso aperto smette di valere (su questa istanza subito, sulle altre entro un minuto). Questo dispositivo
// riceve un cookie nuovo e resta dentro. Stesso freno del login: 10 password sbagliate in 15 minuti e si aspetta.
// Dietro il cancello (proxy.js): serve già una sessione valida.
const MAX_FAILURES = 10;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) return NextResponse.json({ error: "serve la password" }, { status: 400 });

  const attemptId = await recordLoginFailure("esci-ovunque");
  if ((await countRecentLoginFailures("esci-ovunque")) > MAX_FAILURES) {
    await clearLoginAttempt(attemptId);
    return NextResponse.json({ error: "troppi tentativi — riprova tra un quarto d'ora" }, { status: 429 });
  }
  const storedHash = await readDashboardPasswordHash();
  const valid = storedHash
    ? await verifyPassword(password, storedHash)
    : Boolean(process.env.DASHBOARD_PASSWORD) && timingSafeEqual(password, process.env.DASHBOARD_PASSWORD);
  if (!valid) return NextResponse.json({ error: "password errata" }, { status: 401 });
  await clearLoginAttempt(attemptId);

  try {
    const nuovoHash = await hashPassword(password);   // stessa password, sale nuovo → impronta nuova
    await setDashboardPasswordHash(nuovoHash);
    dimenticaImpronta();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, await createSessionCookieValue(await improntaDi(nuovoHash)), SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    console.error("esci-ovunque fallita:", error);
    return NextResponse.json({ error: "non riuscito — riprova" }, { status: 500 });
  }
}
