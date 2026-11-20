import { NextResponse } from "next/server";
import { readProfile, patchShoppingListItem } from "@/lib/store";
import { itemFromParts } from "@/lib/shoppingList";
import { WEEKDAY_KEYS } from "@/lib/dietPlan";

const MEALS = ["colazione", "spuntinoMattina", "pranzo", "spuntinoPomeriggio", "cena"];

// Toglie (o rimette) UN pasto della settimana dalla lista — "quella cena la
// salto" — senza rigenerarla e senza chiamare il modello: ogni voce si
// ricorda da quali pasti viene (parts, vedi lib/shoppingList.js), qui si
// ricalcola solo la somma. Le spunte e i "ce l'ho" non si toccano.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const [day, meal] = typeof body?.slot === "string" ? body.slot.split(":") : [];
  if (!WEEKDAY_KEYS.includes(day) || !MEALS.includes(meal)) {
    return NextResponse.json({ error: "pasto non valido" }, { status: 400 });
  }
  const off = body.off === true;

  const profile = await readProfile();
  let shoppingList = profile.shoppingList || [];
  for (const item of shoppingList) {
    if (!Array.isArray(item.parts) || !item.parts.some((p) => p.slot === body.slot && Boolean(p.off) !== off)) continue;
    const parts = item.parts.map((p) => (p.slot === body.slot ? { ...p, off } : p));
    const { quantity, amount, unit, inactive } = itemFromParts({ ...item, parts });
    shoppingList = await patchShoppingListItem(item.id, { parts, quantity, amount, unit, inactive });
  }
  return NextResponse.json({ shoppingList });
}
