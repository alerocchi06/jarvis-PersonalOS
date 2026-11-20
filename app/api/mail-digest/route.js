import { NextResponse } from "next/server";
import { runMailDigest } from "@/lib/mailDigestJob";

// Prova del riepilogo posta, dietro il login dell'app (come ogni rotta fuori dall'elenco
// del proxy): legge Gmail e mostra cosa direbbe la notifica, SENZA mandarla mai.
export async function GET() {
  const { status, body } = await runMailDigest({ prova: true });
  return NextResponse.json(body, { status });
}
