import { NextResponse } from "next/server";
import { readWeekReview } from "@/lib/weekReview";

export const dynamic = "force-dynamic";

export async function GET() {
  try {

    return NextResponse.json(await readWeekReview());

  } catch (error) {
    console.error("GET /api/review/week fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
