import { NextResponse } from "next/server";
import { readLinks } from "@/lib/store";

export async function GET() {
  try {

    const links = await readLinks();
    return NextResponse.json(links);

  } catch (error) {
    console.error("GET /api/link fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
