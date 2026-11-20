import { NextResponse, after } from "next/server";
import { deleteLink, readLinks } from "@/lib/store";

// Scollega UN collegamento specifico — con più Jarvis collegati insieme
// non ha senso "scollega tutto", va tolto uno per uno.
export async function DELETE(request, { params }) {
  const { id } = await params;
  // Indipendenti fra loro (deleteLink non ha bisogno di sapere cosa c'era
  // prima) — lette in parallelo invece che una via l'altra.
  const [links] = await Promise.all([readLinks(), deleteLink(id)]);
  const link = links.find((l) => l.id === id);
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
