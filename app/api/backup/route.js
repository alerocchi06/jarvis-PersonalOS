import { NextResponse } from "next/server";
import { componiBackup } from "@/lib/backup";
import { getTodayKey } from "@/lib/date";

// Scaricabile a mano dalle Impostazioni (sola lettura). La stessa copia la salva da solo, ogni domenica notte,
// /api/cron/backup (lib/backup.js la compone per entrambi). Va di pari passo con POST /api/backup/restore.
export async function GET() {
  try {
    const backup = await componiBackup();
    return new NextResponse(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="jarvis-backup-${getTodayKey()}.json"`,
      },
    });
  } catch (error) {
    console.error("GET /api/backup fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
