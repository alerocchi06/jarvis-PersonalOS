import { NextResponse } from "next/server";
import { readProfile } from "@/lib/store";
import { getQuotes } from "@/lib/markets";
import { summarizeMarkets } from "@/lib/marketSummary";

export async function POST() {
  try {

    const profile = await readProfile({ light: true });
    const watchlist = profile.watchlist || [];
    const { configured, quotes } = await getQuotes(watchlist.map((w) => w.symbol));
    if (!configured) return NextResponse.json({ error: "manca TWELVE_DATA_API_KEY" }, { status: 400 });

    const summary = await summarizeMarkets(quotes);
    if (!summary) return NextResponse.json({ error: "non sono riuscito a scrivere un riepilogo" }, { status: 500 });

    return NextResponse.json({ summary });

  } catch (error) {
    console.error("POST /api/markets/summary fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
