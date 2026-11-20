import { NextResponse } from "next/server";
import { fetchT } from "@/lib/fetchTimeout";

// Cambio valuta per le spese fatte in viaggio — "50 dollari" diventa
// euro senza dover cercare il tasso a mano. Frankfurter (Banca Centrale
// Europea, frankfurter.app): gratuito, nessuna chiave, aggiornato nei
// giorni feriali — più che sufficiente per una spesa, non un trading
// desk. In cache un'ora: il tasso non cambia certo ogni minuto, ed è
// comunque solo un'indicazione per registrare la spesa in euro.
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const amount = Number(searchParams.get("amount"));
  const from = (searchParams.get("from") || "").toUpperCase();

  if (!Number.isFinite(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(from)) {
    return NextResponse.json({ error: "servono amount e from (es. USD)" }, { status: 400 });
  }
  if (from === "EUR") {
    return NextResponse.json({ amountEur: Math.round(amount * 100) / 100, rate: 1 });
  }

  try {
    const url = `https://api.frankfurter.app/latest?amount=${amount}&from=${from}&to=EUR`;
    const res = await fetchT(url, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`${res.status}`);
    const data = await res.json();
    const amountEur = data?.rates?.EUR;
    if (typeof amountEur !== "number") throw new Error("valuta non riconosciuta");
    return NextResponse.json({ amountEur: Math.round(amountEur * 100) / 100, rate: amountEur / amount });
  } catch (error) {
    console.error("cambio valuta fallito:", error);
    return NextResponse.json({ error: "cambio non disponibile al momento" }, { status: 502 });
  }
}
