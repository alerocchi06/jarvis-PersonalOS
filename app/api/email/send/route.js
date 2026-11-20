import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/mailer";

// L'unica rotta che manda davvero un'email — sempre dietro una conferma
// esplicita in dashboard o in chat (mai chiamata da una cattura da sola).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const to = typeof body?.to === "string" ? body.to.trim() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const text = typeof body?.body === "string" ? body.body.trim() : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !text) {
    return NextResponse.json({ error: "servono un destinatario valido, un oggetto e un corpo" }, { status: 400 });
  }

  try {
    await sendEmail({ to, subject, body: text });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
