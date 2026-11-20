// Scarica il testo di una pagina scelta da un modello (la fonte citata in un
// avviso biglietti) senza fidarsi dell'indirizzo: solo https pubblici
// (lib/safeUrl.js), i reindirizzamenti si seguono a mano — al massimo 3, e ogni
// destinazione si ricontrolla — e il corpo si legge a pezzi fermandosi a
// `maxBytes`, tutto dentro la stessa scadenza (il timer non si ferma finché il
// corpo non è stato letto). Qualunque problema → null.
import { normalizePeerUrl } from "./safeUrl.js";

export async function fetchPageText(url, { fetchImpl = fetch, maxBytes = 1_000_000, ms = 8000, maxRedirects = 3 } = {}) {
  const signal = AbortSignal.timeout(ms);
  let current = url;
  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      if (!normalizePeerUrl(current)) return null;
      const res = await fetchImpl(current, { signal, redirect: "manual", headers: { "User-Agent": "Mozilla/5.0" } });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers?.get?.("location");
        if (!loc) return null;
        current = new URL(loc, current).href;
        continue;
      }
      if (!res.ok) return null;
      if (!res.body?.getReader) return (await res.text()).slice(0, maxBytes);
      const reader = res.body.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        chunks.push(value);
        if (total >= maxBytes) { reader.cancel().catch(() => {}); break; }
      }
      return new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c)))).slice(0, maxBytes);
    }
    return null;
  } catch {
    return null;
  }
}
