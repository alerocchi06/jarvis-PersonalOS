import { NextResponse } from "next/server";
import { createPushSubscription, deletePushSubscription } from "@/lib/store";

// Registra un dispositivo (telefono, computer) per le notifiche push —
// vedi lib/pushClient.js. Protetta come ogni altra rotta dal cancello in
// proxy.js: solo il browser già loggato può chiamarla.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body?.endpoint || !body?.keys?.p256dh || !body?.keys?.auth) {
    return NextResponse.json({ error: "sottoscrizione non valida" }, { status: 400 });
  }
  await createPushSubscription({ endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  if (!body?.endpoint) return NextResponse.json({ error: "endpoint mancante" }, { status: 400 });
  await deletePushSubscription(body.endpoint);
  return NextResponse.json({ ok: true });
}
