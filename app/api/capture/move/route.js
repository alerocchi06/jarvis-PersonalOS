import { NextResponse, after } from "next/server";
import { recordClassificationCorrection } from "@/lib/store";
import { removeCaptureRecord } from "@/lib/captureUndo";
import { MOVABLE_DESTINATIONS } from "@/lib/captureDestinations";
import { runCapture } from "@/lib/capture";

// Toglie la traccia della cattura dal punto sbagliato e la rifà nel punto
// giusto — nasce dal prompt "non ero sicuro, sposta?" in CaptureBar
// (Parte "limbo di classificazione a bassa confidenza"). Solo per le
// destinazioni dove spostare è un'operazione sicura e reversibile: task,
// persone e obiettivi vivono tutti nella stessa tabella tasks, finanze e
// nutrizione hanno una cancellazione a sé già nota (le stesse rotte
// DELETE usate altrove). Debiti, calendario e memoria restano fuori:
// toccano un saldo o una cronologia che non vale la pena automatizzare
// per un caso limite.
const MOVABLE = MOVABLE_DESTINATIONS;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const oldDestinazione = body?.oldDestinazione;
  const oldRecordId = body?.oldRecordId;
  const newDestinazione = body?.newDestinazione;

  if (!text || !MOVABLE.includes(oldDestinazione) || !MOVABLE.includes(newDestinazione) || !oldRecordId) {
    return NextResponse.json({ error: "spostamento non supportato per queste destinazioni" }, { status: 400 });
  }

  // Prima si crea il record nel posto giusto, poi si toglie il vecchio:
  // al contrario, un errore in runCapture (modello giù, database) lasciava
  // la cattura cancellata e mai ricreata.
  const result = await runCapture(text, newDestinazione);
  try {
    await removeCaptureRecord(oldDestinazione, oldRecordId);
  } catch (error) {
    // Meglio un doppione che una cattura persa: si dice nei log.
    console.error("POST /api/capture/move: rimozione del vecchio record fallita:", error);
  }

  // "Jarvis impara dalle correzioni" (lib/classify.js, migration 048):
  // uno spostamento vero è la prova che il classificatore ha sbagliato su
  // questa frase — registrata dopo, con after(), non deve far aspettare
  // la cattura appena rifatta nel posto giusto.
  if (oldDestinazione !== newDestinazione) {
    after(() => recordClassificationCorrection({ text, wrongDestination: oldDestinazione, correctDestination: newDestinazione }).catch(() => {}));
  }

  return NextResponse.json(result);
}
