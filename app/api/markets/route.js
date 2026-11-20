import { NextResponse } from "next/server";
import { readProfile, addWatchlistItem } from "@/lib/store";
import { getQuotes } from "@/lib/markets";

export async function GET() {
  const profile = await readProfile({ light: true });
  const watchlist = profile.watchlist || [];
  const { configured, quotes, unavailable } = await getQuotes(watchlist.map((w) => w.symbol));
  const bySymbol = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
  const items = watchlist.map((w) => ({ ...w, ...bySymbol[w.symbol] }));
  return NextResponse.json({ configured, items, unavailable: Boolean(unavailable) });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const symbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  const label = typeof body?.label === "string" ? body.label.trim() : "";
  if (!symbol) return NextResponse.json({ error: "serve un simbolo" }, { status: 400 });

  const watchlist = await addWatchlistItem(symbol, { symbol, label: label || symbol });
  return NextResponse.json({ watchlist });
}
