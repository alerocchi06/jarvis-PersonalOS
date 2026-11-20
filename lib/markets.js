import { fetchT } from "@/lib/fetchTimeout";
// Prezzi di mercato per la scheda Mercati — Twelve Data (twelvedata.com),
// piano gratuito: chiave personale gratuita, niente carta di credito.
// Un solo giro anche con più simboli: /quote accetta un elenco separato da
// virgole e torna un oggetto per simbolo — o l'oggetto nudo se ne chiedi
// uno solo, normalizzato qui sotto.
export async function getQuotes(symbols) {
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) return { configured: false, quotes: [] };
  if (symbols.length === 0) return { configured: true, quotes: [] };

  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(symbols.join(","))}&apikey=${apiKey}`;
  let data;
  try {
    const res = await fetchT(url, { cache: "no-store" });
    data = await res.json();
  } catch (error) {
    // Un intoppo di rete verso Twelve Data (timeout, DNS, una pagina di
    // errore al posto del JSON) non deve far cadere l'intera scheda con un
    // 500 — stesso trattamento del limite di chiamate qui sotto: prezzi
    // non disponibili, non un errore.
    console.error("mercati: Twelve Data non raggiungibile:", error);
    return { configured: true, quotes: [], unavailable: true };
  }

  // Un errore a livello di intera richiesta (limite di chiamate al minuto
  // superato, chiave non valida...) sostituisce l'intero oggetto con un
  // solo {status:"error",...} — senza questo controllo ogni simbolo
  // veniva letto come "non trovato", messaggio sbagliato per un problema
  // che non ha niente a che fare col simbolo in sé.
  if (data.status === "error" || data.code) {
    return { configured: true, quotes: [], unavailable: true };
  }

  const raw = symbols.length === 1 ? { [symbols[0]]: data } : data;
  const quotes = symbols.map((symbol) => {
    const q = raw[symbol];
    if (!q || q.status === "error" || q.code) return { symbol, ok: false };
    return {
      symbol,
      ok: true,
      name: q.name || symbol,
      currency: q.currency || null,
      price: Number(q.close),
      change: Number(q.change),
      percentChange: Number(q.percent_change),
      dayHigh: q.high != null ? Number(q.high) : null,
      dayLow: q.low != null ? Number(q.low) : null,
      previousClose: q.previous_close != null ? Number(q.previous_close) : null,
      volume: q.volume != null ? Number(q.volume) : null,
      weekHigh52: q.fifty_two_week?.high != null ? Number(q.fifty_two_week.high) : null,
      weekLow52: q.fifty_two_week?.low != null ? Number(q.fifty_two_week.low) : null,
    };
  });

  return { configured: true, quotes };
}
