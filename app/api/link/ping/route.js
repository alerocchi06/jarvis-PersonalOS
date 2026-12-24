import { NextResponse } from "next/server";
import crypto from "crypto";
import { findLinkBySecret, updateLink, readProfile, recordLoginFailure, countRecentLoginFailures, clearLoginAttempt } from "@/lib/store";
import { normalizePeerUrl } from "@/lib/safeUrl";

const PING_SCOPE = "link-ping";
const MAX_PING_FAILURES = 10; // ogni 15 minuti, come il login
const INVITE_TTL_MS = 15 * 60 * 1000;

// Chiamata da un ALTRO Jarvis, non dal proprio — per questo è esclusa dal
// cancello globale (proxy.js) e si autentica da sola, con il PIN
// generato da /api/link/invite invece del cookie di sessione o di
// API_SECRET (che restano privati di questa istanza). Il PIN stesso dice
// quale, fra i tanti inviti eventualmente aperti insieme, è questo.
export async function POST(request) {
  const headerSecret = request.headers.get("x-link-secret");

  // Il PIN è a 6 cifre: senza freno si potrebbe indovinare provando a
  // raffica. Ogni chiamata si registra prima di essere controllata (stesso
  // principio del login) e si toglie solo se il PIN era giusto.
  const attemptId = await recordLoginFailure(PING_SCOPE);
  if ((await countRecentLoginFailures(PING_SCOPE)) > MAX_PING_FAILURES) {
    await clearLoginAttempt(attemptId);
    return NextResponse.json({ error: "troppi tentativi — riprova più tardi" }, { status: 429 });
  }

  const pending = await findLinkBySecret(headerSecret);
  if (!pending || pending.status === "collegato") {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  // Un invito aperto per sempre è un PIN che resta indovinabile per sempre.
  const age = pending.createdAt ? Date.now() - new Date(pending.createdAt).getTime() : 0;
  if (age > INVITE_TTL_MS) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  await clearLoginAttempt(attemptId);

  const body = await request.json().catch(() => null);
  if (typeof body?.url !== "string" || typeof body?.secret !== "string") {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }
  // L'indirizzo del peer finirà in fetch lato server: solo https pubblici.
  const peerUrl = normalizePeerUrl(body.url);
  if (!peerUrl) {
    return NextResponse.json({ error: "indirizzo non valido" }, { status: 400 });
  }

  // Il PIN ha fatto il suo lavoro (dimostrare l'invito): da qui in poi il
  // segreto che l'altro Jarvis dovrà mandare per ogni chiamata futura
  // (sincronizzazione debiti, appuntamenti) è questo nuovo, forte e mai
  // digitato a mano — il PIN corto smette di funzionare da subito, un
  // solo uso possibile.
  const freshIncomingSecret = crypto.randomUUID();
  await updateLink(pending.id, {
    incomingSecret: freshIncomingSecret,
    peerName: typeof body.name === "string" ? body.name.slice(0, 80) : null,
    peerUrl,
    outgoingSecret: body.secret,
    status: "collegato",
  });

  const profile = await readProfile({ light: true });
  return NextResponse.json({ ok: true, name: profile.name || "Jarvis", secret: freshIncomingSecret });
}
