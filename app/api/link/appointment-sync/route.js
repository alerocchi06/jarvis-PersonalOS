import { NextResponse } from "next/server";
import { findLinkBySecret, addAppointment } from "@/lib/store";

// Riceve un appuntamento rispecchiato da un Jarvis collegato (vedi
// lib/link.js, syncAppointmentToPeer) — chiamata da lui, non dall'app
// stessa, per questo è esclusa dal cancello globale (proxy.js) e si
// autentica da sola, stesso schema di debt-sync.
export async function POST(request) {
  const headerSecret = request.headers.get("x-link-secret");
  const link = await findLinkBySecret(headerSecret);
  if (!link || link.status !== "collegato") {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const start = typeof body?.start === "string" ? body.start : "";
  const end = typeof body?.end === "string" ? body.end : "";
  if (!title || !start || !end) {
    return NextResponse.json({ error: "servono title, start e end" }, { status: 400 });
  }

  await addAppointment({
    id: crypto.randomUUID(),
    title,
    start,
    end,
    source: "collegamento",
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
}
