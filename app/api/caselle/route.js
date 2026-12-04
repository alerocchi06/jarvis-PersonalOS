import { NextResponse } from "next/server";
import { readAltreCaselle, togliCasella, readProfile } from "@/lib/store";

// Le caselle di posta collegate (dic 2026): solo gli INDIRIZZI, mai i token. DELETE { email } scollega una delle altre caselle
// (la principale si scollega come sempre da "Avvisi biglietti (Gmail)").
export async function GET() {
  try {
    const [altre, profilo] = await Promise.all([readAltreCaselle(), readProfile({ light: true })]);
    return NextResponse.json({ principale: profilo.googleConnectedEmail || null, altre: altre.map((c) => ({ email: c.email, aggiunta: c.aggiunta || null })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/caselle fallita:", error?.message || error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email) return NextResponse.json({ error: "serve l'indirizzo" }, { status: 400 });
  try {
    await togliCasella(email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/caselle fallita:", error?.message || error);
    return NextResponse.json({ error: "non riuscito" }, { status: 500 });
  }
}
