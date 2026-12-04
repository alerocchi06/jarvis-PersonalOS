import { NextResponse } from "next/server";
import { findLinkBySecret } from "@/lib/store";
import { leggiListe, applicaOp } from "@/lib/listeCondiviseServer";

// Un Jarvis collegato legge o usa le mie liste condivise (dic 2026). Esclusa dal cancello globale (proxy.js: le rotte
// /api/link/*-sync) e si autentica da sola con il segreto del collegamento, come debt-sync e task-sync. Un collegato può
// aggiungere, spuntare e togliere voci, non creare o eliminare liste (lib/listeCondivise.js).
export async function POST(request) {
  const link = await findLinkBySecret(request.headers.get("x-link-secret"));
  if (!link || link.status !== "collegato") return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const op = body?.op;
  try {
    if (!op || op.tipo === "leggi") return NextResponse.json({ liste: await leggiListe() });
    return NextResponse.json({ liste: await applicaOp(op, link.peerName || "Jarvis collegato") });
  } catch (error) {
    console.error("liste-sync fallita:", error?.message || error);
    return NextResponse.json({ error: "non riuscito" }, { status: 500 });
  }
}
