import { NextResponse } from "next/server";
import { readNoteDi, addNotaDi, deleteNotaDi } from "@/lib/store";
import {
  PERSONALIZZA_NOTE_KIND,
  parsePersonalizzaDaNote,
  serializzaPersonalizza,
  unisciPersonalizza,
  validaPersonalizza,
  interpretaRichiestaStile,
} from "@/lib/personalizzaUtente";

// Personalizzazione utente (Gruppo 1): colore accento, scala testo, compatto,
// personalità e comandi rapidi. Salvata nelle note del database (zero migrazioni).
export async function GET() {
  try {
    const note = await readNoteDi(PERSONALIZZA_NOTE_KIND);
    return NextResponse.json({ config: parsePersonalizzaDaNote(note) });
  } catch (error) {
    console.error("GET /api/personalizza fallita:", error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }

  try {
    const note = await readNoteDi(PERSONALIZZA_NOTE_KIND);
    const corrente = parsePersonalizzaDaNote(note);

    let prossimo;
    let riepilogo = null;
    let tema = null;

    if (typeof body.richiesta === "string") {
      const esito = interpretaRichiestaStile(body.richiesta);
      if (!esito.ok) {
        return NextResponse.json({ error: esito.errore }, { status: 400 });
      }
      prossimo = unisciPersonalizza(corrente, esito.patch);
      riepilogo = esito.riepilogo;
      if (esito.tema) tema = esito.tema;
    } else if (body.config && typeof body.config === "object") {
      prossimo = validaPersonalizza(body.config);
    } else {
      prossimo = unisciPersonalizza(corrente, body);
    }

    await addNotaDi(PERSONALIZZA_NOTE_KIND, serializzaPersonalizza(prossimo));
    // Teniamo pulita la tabella rimuovendo le versioni precedenti (non blocca se una fallisce).
    for (const vecchia of note) {
      if (vecchia?.id) await deleteNotaDi(PERSONALIZZA_NOTE_KIND, vecchia.id).catch(() => {});
    }

    return NextResponse.json({ config: prossimo, ...(riepilogo ? { riepilogo } : {}), ...(tema ? { tema } : {}) });
  } catch (error) {
    console.error("POST /api/personalizza fallita:", error);
    return NextResponse.json({ error: "salvataggio non riuscito" }, { status: 500 });
  }
}
