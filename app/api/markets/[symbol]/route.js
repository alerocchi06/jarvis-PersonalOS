import { NextResponse } from "next/server";
import { patchWatchlistItem, removeWatchlistItem } from "@/lib/store";

export async function DELETE(request, { params }) {
  const { symbol } = await params;
  const watchlist = await removeWatchlistItem(symbol);
  return NextResponse.json({ watchlist });
}

// Quanto ne possiedi davvero e a che prezzo l'hai comprato — da lista
// prezzi a portafoglio vero (item 15): con questi due numeri CardMercati
// calcola guadagno/perdita reale, non solo il prezzo del giorno. Entrambi
// opzionali: null/0 toglie la posizione, il simbolo resta un semplice
// titolo seguito come prima.
export async function PATCH(request, { params }) {
  const { symbol } = await params;
  const body = await request.json().catch(() => null);
  const quantity = Number(body?.quantity);
  const avgCost = Number(body?.avgCost);
  const hasPosition = Number.isFinite(quantity) && quantity > 0 && Number.isFinite(avgCost) && avgCost > 0;

  const watchlist = await patchWatchlistItem(symbol, {
    quantity: hasPosition ? quantity : null,
    avgCost: hasPosition ? avgCost : null,
  });
  return NextResponse.json({ watchlist });
}
