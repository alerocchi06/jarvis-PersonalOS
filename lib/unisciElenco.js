// Salvare un elenco di oggetti con `id` (es. i viaggi) senza cancellare ciò che è cambiato altrove. La scheda ha la sua copia
// `prima`, l'utente la trasforma in `dopo`; sul server intanto c'è `fresca`. Si applicano a `fresca` solo le differenze fra prima e
// dopo: tolti quelli che l'utente ha tolto, sostituiti o aggiunti quelli che ha cambiato o creato; tutto il resto resta com'è sul
// server. Pura, provata in tests/unisciElenco.test.mjs. Stessa idea di lib/universitaSalva.js, un livello più in giù.
export function unisciElenco(prima = [], dopo = [], fresca = []) {
  const p = new Map((prima || []).map((x) => [x.id, x]));
  const d = new Map((dopo || []).map((x) => [x.id, x]));
  const tolti = new Set([...p.keys()].filter((id) => !d.has(id)));
  const cambiati = new Map([...d].filter(([id, x]) => p.get(id) !== x));
  const out = [];
  const visti = new Set();
  for (const x of fresca || []) {
    if (tolti.has(x.id)) continue;
    out.push(cambiati.has(x.id) ? cambiati.get(x.id) : x);
    visti.add(x.id);
  }
  // i nuovi (o quelli cambiati qui ma spariti dal server) si aggiungono nell'ordine in cui stanno in `dopo`
  for (const [id, x] of cambiati) if (!visti.has(id)) out.push(x);
  return out;
}
