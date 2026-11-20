import { NextResponse } from "next/server";
import { readFinanceSnapshots } from "@/lib/store";

// La scheda legge sempre l'ultima istantanea salvata (Parte 5.8). Il
// caricamento della pagina non chiama mai il modello: qui c'è solo lettura.
export async function GET() {
  try {

    const snapshots = await readFinanceSnapshots({ limit: 40 });
    const latest = snapshots[snapshots.length - 1] || null;
    const previous = snapshots[snapshots.length - 2] || null;

    // Lo storico serve alla lista e allo sparkline (patrimonio e data):
    // il dettaglio per categoria lo usa solo l'ultima istantanea (la bozza
    // in Finanze). Toglierlo dalle altre dimezza una risposta che la Home
    // ricarica ogni 90 secondi e che cresce a ogni spesa registrata (ogni
    // spesa aggiunge un'istantanea).
    return NextResponse.json({
      configured: Boolean(process.env.FINANCE_FILE_PATH),
      snapshots: snapshots.map(({ categories, ...rest }) => rest),
      latest,
      previous,
    });

  } catch (error) {
    console.error("GET /api/finance fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
