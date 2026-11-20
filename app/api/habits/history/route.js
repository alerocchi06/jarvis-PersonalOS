import { NextResponse } from "next/server";
import { readHabitHistory } from "@/lib/habitStats";

export async function GET() {
  try {

    const history = await readHabitHistory();
    return NextResponse.json(history);

  } catch (error) {
    console.error("GET /api/habits/history fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
