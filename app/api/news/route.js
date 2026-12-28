import { NextResponse } from "next/server";
import { APP } from "@/lib/app";
import { readNoteDi } from "@/lib/store";
import { PERSONALIZZA_NOTE_KIND, parsePersonalizzaDaNote } from "@/lib/personalizzaUtente";
import { sezioniPerInteressi, SEZIONI, leggiRss, filtra, unisci } from "@/lib/news";

export const dynamic = "force-dynamic";

// Titoli dai feed pubblici (lib/news.js): nessuna AI, nessun dato dell'utente verso fuori. Una fonte che non risponde non fa cadere
// le altre. La copia vale 10 minuti, così aprire la pagina più volte non martella i feed.
async function scarica({ url, fonte, filtro, max = 12 }) {
  const r = await fetch(url, { next: { revalidate: 600 }, signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0 (compatible; reader)" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return filtra(leggiRss(await r.text(), 60, fonte), filtro).slice(0, max);
}

export async function GET(request) {
  const compatto = new URL(request.url).searchParams.get("compatto") === "1";
  let interessi;
  if (!compatto && APP.id === "jarvis") {
    const note = await readNoteDi(PERSONALIZZA_NOTE_KIND);
    interessi = parsePersonalizzaDaNote(note).interessi;
  }
  const listaSezioni = compatto ? SEZIONI.filter((s) => s.id === "generali") : sezioniPerInteressi(interessi);
  const sezioni = await Promise.all(listaSezioni.map(async (s) => {
    const esiti = await Promise.allSettled(s.feed.map((f) => scarica(f)));
    // un elenco per argomento (Inter, F1, Mercati...): ognuno è una rubrica; per le altre sezioni uno solo
    const rubriche = new Map();
    esiti.forEach((e, i) => {
      const tema = s.feed[i].tema || "";
      if (e.status === "rejected") { console.error(`news: ${s.id} (${s.feed[i].fonte}) non raggiungibile:`, e.reason?.message || e.reason); return; }
      if (!rubriche.has(tema)) rubriche.set(tema, []);
      rubriche.get(tema).push(e.value.map((v) => ({ ...v, tema: tema || null })));
    });
    const maxVoci = compatto ? 6 : (s.id === "generali" ? 24 : s.id === "interessi" ? 6 : 20);
    const voci = [...rubriche.values()].flatMap((elenchi) => unisci(elenchi, maxVoci));
    return { id: s.id, etichetta: s.etichetta, voci };
  }));
  return NextResponse.json({ sezioni, aggiornato: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
