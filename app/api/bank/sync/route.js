import { NextResponse } from "next/server";
import { syncBank } from "@/lib/bank";

export async function POST() {
  try {
    const result = await syncBank();
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  } catch (error) {
    console.error("POST /api/bank/sync fallita:", error);
    return NextResponse.json({ ok: false, error: error.message || "errore interno" }, { status: 502 });
  }
}
