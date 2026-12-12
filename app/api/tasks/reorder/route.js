import { NextResponse } from "next/server";
import { updateState } from "@/lib/store";
import { tagsDopoSpostamento } from "@/lib/rimanda";
import { getTodayKey } from "@/lib/date";

// Il client manda l'elenco ordinato completo della fascia di destinazione
// dopo il rilascio della carta (Parte 5.4): qui si riscrivono le posizioni
// di quella fascia, e la fascia stessa se la carta è arrivata da un'altra —
// una sola chiamata copre sia il riordino che il cambio colonna.
export async function PATCH(request) {
  const body = await request.json().catch(() => null);
  const fascia = typeof body?.fascia === "string" ? body.fascia : null;
  const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : null;

  if (!fascia || !orderedIds) {
    return NextResponse.json({ error: "servono fascia e orderedIds" }, { status: 400 });
  }

  await updateState((state) => {
    const positionById = new Map(orderedIds.map((id, i) => [id, i]));
    // Stessa referenza per chi non cambia davvero: il client rimanda
    // sempre l'elenco intero della colonna di arrivo, ma solo la carta
    // spostata (e le carte scavalcate, se ce ne sono) hanno davvero un
    // fascia/position nuovo — le altre restano identiche. persistState
    // (lib/store.js, syncRows) scrive su Supabase una riga per ogni
    // oggetto con una referenza diversa da prima: senza questo controllo,
    // trascinare UNA carta in una colonna di dieci riscriveva tutte e
    // dieci invece di una sola.
    const tasks = state.tasks.map((t) => {
      if (!positionById.has(t.id)) return t;
      const position = positionById.get(t.id);
      // un task rimandato a un giorno e trascinato altrove non deve tornare indietro da solo
      const tags = tagsDopoSpostamento(t, fascia, getTodayKey());
      if (t.fascia === fascia && t.position === position && tags === t.tags) return t;
      return { ...t, fascia, position, tags };
    });
    return { ...state, tasks };
  });

  return NextResponse.json({ ok: true });
}
