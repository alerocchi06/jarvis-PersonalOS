import { NextResponse } from "next/server";
import { sincronizzaOra } from "@/lib/lyftaServer";
import { lyftaConfigurata, leggiProssimo } from "@/lib/lyfta";
import { getTodayKey } from "@/lib/date";

// Quando apri la Palestra (al massimo ogni qualche minuto, lo decide la scheda): scarica da Lyfta gli ultimi giorni.
// Non è una chiamata al modello: solo la lettura dell'API di Lyfta.
export async function POST() {
  if (!lyftaConfigurata()) return NextResponse.json({ ok: true, collegata: false });
  try {
    const [r, prossimo] = await Promise.all([sincronizzaOra(7), leggiProssimo(getTodayKey()).catch(() => null)]);
    return NextResponse.json({ ...r, collegata: true, prossimo });
  } catch (error) {
    console.error("POST /api/lyfta/sync fallita:", error);
    return NextResponse.json({ ok: false, collegata: true, error: "sincronizzazione non riuscita" }, { status: 500 });
  }
}
