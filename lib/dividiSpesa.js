// Calcolo puro per dividere una spesa con amici (stile Splitwise):
// registra solo la tua quota nelle spese e genera i crediti verso gli altri nei debiti.
// Lavora in centesimi interi per non perdere né inventare mai un centesimo.

const MAX_PERSONE = 20;

export function parsePersone(input) {
  const grezzi = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(/\s*(?:,|;|\be\b)\s*/i)
      : [];
  const viste = new Set();
  const out = [];
  for (const raw of grezzi) {
    if (typeof raw !== "string") continue;
    const nome = raw.trim().slice(0, 60);
    if (!nome) continue;
    const chiave = nome.toLowerCase();
    if (viste.has(chiave)) continue;
    viste.add(chiave);
    out.push(nome);
    if (out.length >= MAX_PERSONE) break;
  }
  return out;
}

export function calcolaDivisione(opts) {
  if (!opts || typeof opts !== "object") return null;
  const totaleNum = Number(opts.totale);
  if (!Number.isFinite(totaleNum) || totaleNum <= 0) return null;
  const persone = parsePersone(opts.persone);
  if (!persone.length) return null;

  const includiMe = opts.includiMe !== false;
  const partecipanti = persone.length + (includiMe ? 1 : 0);
  const totaleCenti = Math.round(totaleNum * 100);
  if (totaleCenti <= 0) return null;

  const quotaAmicoCenti = Math.floor(totaleCenti / partecipanti);
  if (quotaAmicoCenti <= 0) return null;

  let restoCenti = totaleCenti - quotaAmicoCenti * partecipanti;
  const miaQuotaCenti = includiMe ? quotaAmicoCenti + restoCenti : 0;
  if (includiMe) restoCenti = 0;

  const quote = persone.map((persona, i) => ({
    persona,
    importo: (quotaAmicoCenti + (i < restoCenti ? 1 : 0)) / 100,
  }));

  return {
    totale: totaleCenti / 100,
    partecipanti,
    miaQuota: miaQuotaCenti / 100,
    quote,
  };
}
