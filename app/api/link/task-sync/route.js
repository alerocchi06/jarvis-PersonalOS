import { NextResponse } from "next/server";
import { findLinkBySecret, addTask } from "@/lib/store";

// Riceve un task rispecchiato da un Jarvis collegato (vedi lib/link.js,
// syncTaskToPeer) — chiamata da lui, non dall'app stessa, per questo è
// esclusa dal cancello globale (proxy.js) e si autentica da sola, stesso
// schema di debt-sync e appointment-sync.
export async function POST(request) {
  const headerSecret = request.headers.get("x-link-secret");
  const link = await findLinkBySecret(headerSecret);
  if (!link || link.status !== "collegato") {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const fascia = ["in-ritardo", "oggi", "questa-settimana", "più-avanti"].includes(body?.fascia) ? body.fascia : "oggi";
  if (!title) {
    return NextResponse.json({ error: "serve title" }, { status: 400 });
  }

  await addTask({
    id: crypto.randomUUID(),
    title,
    note: `Da ${link.peerName || "un Jarvis collegato"}`,
    fascia,
    persona: link.peerName || null,
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
}
