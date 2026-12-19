import { NextResponse } from "next/server";
import { readTasksForList, readMemory, readAppointmentsLight, readIndiceHash, upsertIndice, deleteIndice, cercaIndice } from "@/lib/store";
import { incorpora, EmbeddingNonDisponibile } from "@/lib/embeddings";
import { elementiDaIndicizzare, daAggiornare, risultatiDaTrovati } from "@/lib/semantica";
import { looksSensitive } from "@/lib/finanza";

export const maxDuration = 60;

// La ricerca per significato. Parte SOLO quando l'utente preme "Cerca per significato" (mai da sola, mai al caricamento):
//   { azione: "indice" }  → calcola i vettori che mancano (al massimo 64 per volta) e dice quanti ne restano;
//   { q: "…" }            → calcola il vettore della domanda e restituisce gli elementi più vicini, nel formato di /api/search.
// L'indice vive in ricerca_indice (migration_061). Se manca, la risposta lo dice in chiaro.
const LOTTO = 64;

async function leggiElementi() {
  const [tasks, memory, appointments] = await Promise.all([
    readTasksForList(),
    readMemory(300),
    readAppointmentsLight(),
  ]);
  return elementiDaIndicizzare({ tasks, memory, appointments });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  try {
    const elementi = await leggiElementi();
    let esistenti;
    try { esistenti = await readIndiceHash(); }
    catch (e) { return NextResponse.json({ error: "L'indice per la ricerca non c'è ancora: esegui la migrazione 061 su Supabase.", dettaglio: e.message }, { status: 501 }); }
    const piano = daAggiornare(elementi, esistenti);

    if (body?.azione === "indice") {
      const lotto = piano.daFare.slice(0, LOTTO);
      if (lotto.length) {
        const vettori = await incorpora(lotto.map((e) => e.testo));
        await upsertIndice(lotto.map((e, i) => ({ ref: e.ref, kind: e.kind, hash: e.hash, vec: vettori[i] })).filter((r) => Array.isArray(r.vec)));
      }
      if (piano.daTogliere.length) await deleteIndice(piano.daTogliere);
      return NextResponse.json({ indicizzati: lotto.length, mancanti: Math.max(0, piano.daFare.length - lotto.length), totale: elementi.length });
    }

    const q = typeof body?.q === "string" ? body.q.trim() : "";
    if (q.length < 3 || q.length > 200) return NextResponse.json({ error: "scrivi almeno tre lettere" }, { status: 400 });
    if (looksSensitive(q)) return NextResponse.json({ error: "Per privacy la ricerca per significato non invia soldi o salute a servizi esterni: usa la ricerca normale." }, { status: 400 });
    const [vettore] = await incorpora([q]);
    const trovati = await cercaIndice(vettore, 30);
    const mappa = new Map(elementi.map((e) => [e.ref, e]));
    return NextResponse.json({ results: risultatiDaTrovati(trovati, mappa), mancanti: piano.daFare.length });
  } catch (error) {
    if (error instanceof EmbeddingNonDisponibile) return NextResponse.json({ error: "Manca la chiave OpenAI per calcolare i vettori." }, { status: 501 });
    console.error("POST /api/search/significato fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
