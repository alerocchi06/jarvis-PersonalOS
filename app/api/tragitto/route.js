import { NextResponse } from "next/server";
import { tempoFra } from "@/lib/tragittoServer";

// Quanto ci vuole fra due luoghi (dic 2026, idea 33): POST { da, a } → { piedi, auto } in minuti, o { trovato: false }.
// POST e non GET: i luoghi degli impegni non devono finire negli indirizzi (e quindi nei log). Dietro il login come ogni rotta.
// Lo chiede il calendario solo per due impegni consecutivi in posti diversi; in lib/scrittureInFila.js sta fra le "lente".
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const da = String(body?.da || "").trim().slice(0, 120), a = String(body?.a || "").trim().slice(0, 120);
  if (da.length < 3 || a.length < 3) return NextResponse.json({ error: "servono due luoghi" }, { status: 400 });
  try {
    const t = await tempoFra(da, a);
    return NextResponse.json(t ? { trovato: true, ...t } : { trovato: false });
  } catch (error) {
    console.error("tragitto non calcolato:", error?.message || error);
    return NextResponse.json({ trovato: false, error: "servizio non raggiungibile" }, { status: 502 });
  }
}
