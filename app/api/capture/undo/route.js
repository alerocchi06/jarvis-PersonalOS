import { NextResponse } from "next/server";
import { removeCaptureRecord, UNDOABLE } from "@/lib/captureUndo";

// "Annulla" sotto la barra di cattura: toglie quello che la cattura appena
// fatta ha scritto. Solo per le destinazioni dove è sicuro (vedi lib/captureUndo.js).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const destinazione = body?.destinazione;
  const recordId = body?.recordId;
  if (!UNDOABLE.includes(destinazione) || typeof recordId !== "string" || !recordId) {
    return NextResponse.json({ error: "non annullabile" }, { status: 400 });
  }
  try {
    await removeCaptureRecord(destinazione, recordId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/capture/undo fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
