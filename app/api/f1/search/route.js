import { NextResponse } from "next/server";
import { searchConstructors } from "@/lib/f1";

export async function GET(request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ teams: [] });
  try {
    const teams = await searchConstructors(q);
    return NextResponse.json({ teams });
  } catch (error) {
    console.error("f1: ricerca scuderie fallita:", error);
    return NextResponse.json({ teams: [] });
  }
}
