import { NextResponse } from "next/server";
import { readPeriodComparison } from "@/lib/weekReview";

export const dynamic = "force-dynamic";

// Confronto tra due periodi a scelta (item 56, 68): "un anno fa" è solo
// un caso particolare — questa "a" e questa "b" arrivano dal chiamante,
// niente logica di anno o mese qui dentro.
export async function GET(request) {
  try {

    const { searchParams } = new URL(request.url);
    const from1 = searchParams.get("from1");
    const to1 = searchParams.get("to1");
    const from2 = searchParams.get("from2");
    const to2 = searchParams.get("to2");
    if (!from1 || !to1 || !from2 || !to2) {
      return NextResponse.json({ error: "servono from1, to1, from2, to2" }, { status: 400 });
    }
    const result = await readPeriodComparison(from1, to1, from2, to2);
    return NextResponse.json(result);

  } catch (error) {
    console.error("GET /api/review/compare fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
