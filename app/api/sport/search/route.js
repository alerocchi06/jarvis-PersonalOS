import { NextResponse } from "next/server";
import { searchEspnTeams } from "@/lib/espn";
import { searchTeams } from "@/lib/sportsdb";

export async function GET(request) {
  try {
    const q = new URL(request.url).searchParams.get("q")?.trim();
    if (!q) return NextResponse.json({ teams: [] });
    const [espnRes, sdbRes] = await Promise.allSettled([searchEspnTeams(q), searchTeams(q)]);
    const espn = espnRes.status === "fulfilled" ? espnRes.value : [];
    const sdb = sdbRes.status === "fulfilled" ? sdbRes.value : [];
    const seen = new Set(espn.map((t) => String(t.name || "").toLowerCase()));
    const teams = [...espn, ...sdb.filter((t) => !seen.has(String(t.name || "").toLowerCase()))];
    return NextResponse.json({ teams });
  } catch (error) {
    console.error("GET /api/sport/search fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
