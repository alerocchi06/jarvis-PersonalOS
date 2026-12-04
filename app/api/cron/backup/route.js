import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { componiBackup } from "@/lib/backup";
import { salvaBackupAutomatico } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

// Backup automatico (27 nov 2026): ogni domenica notte (vercel*.json) la stessa copia del backup a mano viene salvata
// in un contenitore privato di Supabase Storage; si tengono le ultime 8. Nessuna notifica: lo vedi in Impostazioni →
// Dati. Protetta da CRON_SECRET come gli altri cron; con ?prova=1 compone la copia e dice quanto pesa, senza salvarla.
export const maxDuration = 60;

export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  try {
    const testo = JSON.stringify(await componiBackup());
    const kb = Math.round(testo.length / 1024);
    if (request.nextUrl.searchParams.get("prova") === "1") return NextResponse.json({ ok: true, prova: true, salvato: false, kb });
    const nome = `${getTodayKey()}.json`;
    await salvaBackupAutomatico(nome, testo);
    return NextResponse.json({ ok: true, nome, kb });
  } catch (error) {
    console.error("GET /api/cron/backup fallita:", error);
    return NextResponse.json({ ok: false, error: error.message || "errore interno" }, { status: 500 });
  }
}
