import { NextResponse } from "next/server";
import { readProfile, salvaDietaSpesa, patchShoppingListItem, addShoppingListItem, removeShoppingListItem } from "@/lib/store";
import { extractShoppingList } from "@/lib/shoppingList";
import { unisciSpesaConManuali } from "@/lib/shoppingCategories";
import { WEEKDAY_KEYS } from "@/lib/dietPlan";

// Genera la lista da capo, sostituendo quella corrente — come una nuova
// scheda dieta sostituisce la vecchia (Parte 6, solo da un pulsante
// premuto). Le quantità dipendono dal calendario palestra della settimana
// (lib/shoppingList.js): si genera dopo averlo impostato.
export async function POST(request) {
  // La lista copre sempre lunedì–domenica, qualunque sia il giorno in cui la
  // si genera; "skipDays" toglie i giorni in cui non si fa la spesa.
  const body = await request.json().catch(() => null);
  const skipDays = Array.isArray(body?.skipDays) ? body.skipDays.filter((d) => WEEKDAY_KEYS.includes(d)) : [];
  if (new Set(skipDays).size >= WEEKDAY_KEYS.length) {
    return NextResponse.json({ error: "hai escluso tutti i giorni" }, { status: 400 });
  }
  const profile = await readProfile();
  if (!profile.dietPlan) {
    return NextResponse.json({ error: "carica prima la tua dieta" }, { status: 400 });
  }

  const risultato = await extractShoppingList(profile.dietPlan, profile.gymSchedule || {}, skipDays);
  if (!risultato) {
    return NextResponse.json({ error: "non sono riuscito a preparare la lista" }, { status: 502 });
  }

  const { items, cache } = risultato;
  const generati = items.map((item) => ({
    id: crypto.randomUUID(),
    name: item.name,
    quantity: item.quantity,
    category: item.category,
    amount: item.amount,
    unit: item.unit,
    parts: item.parts,
    partsUnit: item.partsUnit,
    inactive: item.inactive,
    haveAmount: null,
    bought: false,
    inStock: false,
  }));
  const shoppingList = unisciSpesaConManuali(generati, profile.shoppingList);

  // la memoria delle risposte per testo vive dentro la dieta (si azzera da sola quando la dieta cambia)
  await salvaDietaSpesa({
    shoppingList,
    ...(cache !== profile.dietPlan.ingredientiCache && { dietPlan: { ...profile.dietPlan, ingredientiCache: cache } }),
  });

  return NextResponse.json({ shoppingList });
}

// Tre stati per voce: "bought" (presa al supermercato), "inStock" (ce
// l'ho già a casa, non serve comprarla per niente) e "haveAmount" (ce
// l'ho in parte — es. 100g di insalata quando ne servono 1400 — quindi
// va ancora comprata ma di meno: un numero, non un tocco, e solo per le
// voci con una quantità vera in "amount"/"unit", vedi lib/shoppingList.js).
// Al posto della vecchia dispensa con quantità comprata e consumo a
// settimana — un conto che l'utente non ha mai capito come usare.
export async function PATCH(request) {
  const body = await request.json().catch(() => null);
  if (!body?.id) return NextResponse.json({ error: "serve l'id dell'alimento" }, { status: 400 });

  const patch = {};
  if ("bought" in body) patch.bought = Boolean(body.bought);
  if ("inStock" in body) patch.inStock = Boolean(body.inStock);
  if ("quantity" in body && typeof body.quantity === "string") patch.quantity = body.quantity.trim();
  if ("amount" in body) {
    const v = Number(body.amount);
    patch.amount = Number.isFinite(v) && v > 0 ? v : null;
  }
  if ("unit" in body && ["g", "ml", "pz"].includes(body.unit)) patch.unit = body.unit;
  if ("haveAmount" in body) {
    const v = Number(body.haveAmount);
    patch.haveAmount = Number.isFinite(v) && v > 0 ? v : null;
  }

  const shoppingList = await patchShoppingListItem(body.id, patch);
  return NextResponse.json({ shoppingList });
}

// Aggiunge un alimento scritto a mano — la lista generata è un buon punto
// di partenza, non l'unica fonte (Parte 6: capita di volerci aggiungere
// qualcosa che la dieta non prevede).
export async function PUT(request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "serve un nome" }, { status: 400 });

  const item = {
    id: crypto.randomUUID(),
    name,
    quantity: typeof body.quantity === "string" ? body.quantity.trim() : "",
    amount: null,
    unit: null,
    haveAmount: null,
    bought: false,
    inStock: false,
  };
  const shoppingList = await addShoppingListItem(item);
  return NextResponse.json({ shoppingList });
}

export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "serve l'id dell'alimento" }, { status: 400 });

  const shoppingList = await removeShoppingListItem(id);
  return NextResponse.json({ shoppingList });
}
