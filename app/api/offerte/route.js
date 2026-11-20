import { NextResponse } from "next/server";
import { createAssignment, readAssignments } from "@/lib/store";
import { leggiRichiesta } from "@/lib/offerte";
import { scaricaCanale } from "@/lib/canaleTelegram";
import { CANALE_OFFERTE, MAX_ATTIVE, offerteAttive, controllaRichiesta } from "@/lib/offerteEsegui";

export const maxDuration = 30;

const soloOfferte = (l) => l.filter((a) => a.kind === "watch" && a.params?.tipo === "offerta");

// GET: le richieste ancora aperte e quelle trovate. POST {testo}: ne apre una nuova e la controlla subito sugli ultimi post del canale.
// Si cancella con DELETE /api/assignments/<id>. Nessun modello: solo confronti di testo (lib/offerte.js).
export async function GET() {
  try {
    const tutte = soloOfferte(await readAssignments({ status: ["active", "done"] }));
    return NextResponse.json({ richieste: tutte.map((a) => ({ id: a.id, testo: a.title, stato: a.status, parole: a.params.parole, maxPrezzo: a.params.maxPrezzo ?? null, trovate: a.params.trovate || (a.params.trovata ? [a.params.trovata] : []), creata: a.createdAt })) });
  } catch (error) {
    console.error("GET /api/offerte fallita:", error);
    return NextResponse.json({ error: error.message || "lettura fallita" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const testo = typeof body?.testo === "string" ? body.testo.trim().slice(0, 120) : "";
  const ric = leggiRichiesta(testo);
  if (!ric.parole.length) return NextResponse.json({ error: "scrivi cosa cerchi (per esempio: monitor 27 pollici sotto 200 euro)" }, { status: 400 });
  try {
    if ((await offerteAttive()).length >= MAX_ATTIVE) return NextResponse.json({ error: `ne hai già ${MAX_ATTIVE} aperte: toglierne una prima` }, { status: 429 });
    const a = await createAssignment({ kind: "watch", title: testo, status: "active", params: { tipo: "offerta", canale: CANALE_OFFERTE, parole: ric.parole, maxPrezzo: ric.maxPrezzo, ultimoId: 0 } });
    let trovate = [];
    try { trovate = await controllaRichiesta(a, await scaricaCanale(CANALE_OFFERTE, 3), { avvisa: false }); } catch (e) { console.error("offerta: primo controllo fallito, ci penserà il giro:", e?.message || e); }
    return NextResponse.json({ id: a.id, trovate });
  } catch (error) {
    console.error("POST /api/offerte fallita:", error);
    return NextResponse.json({ error: error.message || "creazione fallita" }, { status: 500 });
  }
}
