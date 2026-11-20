import { NextResponse } from "next/server";
import { findLinkBySecret, deleteLink } from "@/lib/store";

// Riceve la notifica che l'altro lato ha rimosso IL SUO collegamento —
// così anche qui non resta "collegato" un peer che in realtà non c'è più
// (vedi app/api/link/[id]/route.js). Stessa autenticazione delle altre
// *-sync: il segreto stesso è la chiave di ricerca, non un id dichiarato.
export async function POST(request) {
  try {

    const headerSecret = request.headers.get("x-link-secret");
    const link = await findLinkBySecret(headerSecret);
    if (!link) {
      return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
    }
    await deleteLink(link.id);
    return NextResponse.json({ ok: true });

  } catch (error) {
    console.error("POST /api/link/unlink-sync fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
