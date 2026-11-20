import { NextResponse } from "next/server";
import { updateState } from "@/lib/store";
import { readSpreadsheetGrids, extractFinanceSnapshot } from "@/lib/finance";

// L'estrazione parte solo da qui — mai dal caricamento della pagina (regola
// ferrea della Parte 5.8): è la chiamata più costosa del sistema, dentro ci
// passa il foglio intero.
export async function POST() {
  const filePath = process.env.FINANCE_FILE_PATH;
  if (!filePath) {
    return NextResponse.json(
      { error: "FINANCE_FILE_PATH non impostato in .env.local" },
      { status: 400 }
    );
  }

  let grids;
  try {
    grids = await readSpreadsheetGrids(filePath);
  } catch (error) {
    return NextResponse.json({ error: `non riesco a leggere il file: ${error.message}` }, { status: 400 });
  }

  let extracted;
  try {
    extracted = await extractFinanceSnapshot(grids);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 502 });
  }

  const snapshot = { id: crypto.randomUUID(), extractedAt: new Date().toISOString(), ...extracted };
  await updateState((state) => ({
    ...state,
    finance: { ...state.finance, snapshots: [...(state.finance?.snapshots || []), snapshot] },
  }));

  return NextResponse.json({ snapshot });
}
