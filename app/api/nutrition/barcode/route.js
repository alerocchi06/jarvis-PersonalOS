import { NextResponse } from "next/server";
import { fetchT } from "@/lib/fetchTimeout";
import { pulisciCodice, estraiProdottoOFF } from "@/lib/codiceBarre";

// Cerca un prodotto alimentare per codice a barre su Open Food Facts (100% gratuito, nessuna AI).
export async function GET(request) {
  const code = pulisciCodice(request.nextUrl.searchParams.get("code"));
  if (!code) {
    return NextResponse.json({ error: "inserisci un codice a barre valido (8-14 cifre)" }, { status: 400 });
  }
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_it,generic_name,brands,serving_quantity,nutriments`;
    const r = await fetchT(url, {
      timeoutMs: 8000,
      headers: { "User-Agent": "JarvisPersonalApp/1.0 (contact@local)" },
    });
    if (!r.ok) return NextResponse.json({ error: "servizio Open Food Facts non disponibile" }, { status: 502 });
    const data = await r.json().catch(() => null);
    const prodotto = estraiProdottoOFF(data);
    if (!prodotto) return NextResponse.json({ error: "prodotto non trovato su Open Food Facts" }, { status: 404 });
    return NextResponse.json({ code, prodotto });
  } catch (error) {
    console.error("GET /api/nutrition/barcode fallita:", error?.message || error);
    return NextResponse.json({ error: "non riesco a raggiungere Open Food Facts" }, { status: 502 });
  }
}
