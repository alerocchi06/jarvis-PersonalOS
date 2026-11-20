import { NextResponse } from "next/server";
import { searchTeams } from "@/lib/sportsdb";

export async function GET(request) {
  try {

    const q = new URL(request.url).searchParams.get("q")?.trim();
    if (!q) return NextResponse.json({ teams: [] });
    const teams = await searchTeams(q);
    return NextResponse.json({ teams });

  } catch (error) {
    console.error("GET /api/sport/search fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
