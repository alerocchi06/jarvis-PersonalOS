import { NextResponse, after } from "next/server";
import { deleteLink, readLinks } from "@/lib/store";

// Scollega UN collegamento specifico — con più Jarvis collegati insieme
// non ha senso "scollega tutto", va tolto uno per uno.
export async function DELETE(request, { params }) {
  const { id } = await params;
  // Prima si legge il collegamento per avere peerUrl e outgoingSecret,
  // poi lo si cancella: in parallelo deleteLink poteva finire prima di
  // readLinks facendo saltare la notifica unlink-sync all'altro Jarvis.
  const links = await readLinks();
  const link = links.find((l) => l.id === id);
  await deleteLink(id);
  // Avvisa l'altro lato che il collegamento non c'è più, così non resta
  // "collegato" lì mentre qui è già sparito (vedi unlink-sync) — un
  // tentativo con after(), non deve mai far fallire né rallentare lo
  // scollegamento locale se lui non risponde.
  if (link?.peerUrl && link?.outgoingSecret) {
    after(() =>
      fetch(`${link.peerUrl}/api/link/unlink-sync`, {
        method: "POST",
        headers: { "X-Link-Secret": link.outgoingSecret },
        signal: AbortSignal.timeout(5000),
      }).catch(() => {})
    );
  }
  return NextResponse.json({ ok: true });
}
