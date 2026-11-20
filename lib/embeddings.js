// Calcola i vettori ("embeddings") per la ricerca per significato: un modello trasforma un testo in 256 numeri, e testi
// che significano cose simili finiscono vicini. Usa OpenAI (la chiave c'è già per le note vocali): text-embedding-3-small,
// circa 2 centesimi per milione di parole — un archivio personale costa meno di un centesimo. Gira SOLO quando premi
// "Cerca per significato" nella ricerca: mai al caricamento di una pagina.
import { DIMENSIONI } from "@/lib/semantica";

const MODELLO = "text-embedding-3-small";

export class EmbeddingNonDisponibile extends Error {}

// testi: array di stringhe (al massimo 64 per volta). Ritorna un array di vettori (array di numeri).
export async function incorpora(testi) {
  const chiave = process.env.OPENAI_API_KEY;
  if (!chiave) throw new EmbeddingNonDisponibile("OPENAI_API_KEY non configurata");
  if (!Array.isArray(testi) || testi.length === 0) return [];
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${chiave}` },
    body: JSON.stringify({ model: MODELLO, input: testi.slice(0, 64), dimensions: DIMENSIONI }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`embedding fallito (${res.status})`);
  const d = await res.json();
  return (d.data || []).sort((a, b) => a.index - b.index).map((x) => x.embedding);
}
