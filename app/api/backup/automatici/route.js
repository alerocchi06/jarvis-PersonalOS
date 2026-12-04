import { NextResponse } from "next/server";
import { elencaBackupAutomatici, linkBackupAutomatico } from "@/lib/store";

// Le copie automatiche della domenica (/api/cron/backup): l'elenco per Impostazioni → Dati, e con ?scarica=AAAA-MM-GG.json
// un rimando a un collegamento valido un minuto (il contenitore è privato). Sola lettura, dietro il login (proxy).
export async function GET(request) {
  try {
    const nome = request.nextUrl.searchParams.get("scarica");
    if (nome) return NextResponse.redirect(await linkBackupAutomatico(nome));
    return NextResponse.json({ copie: await elencaBackupAutomatici() });
  } catch (error) {
    console.error("GET /api/backup/automatici fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
