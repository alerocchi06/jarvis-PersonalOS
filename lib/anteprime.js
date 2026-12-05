// Le anteprime delle righe Abitudini, Sport e F1 in fondo a Oggi (6 dic 2026, l'utente: "i tasti abitudini, sport, f1 non mi
// piacciono, bisogna migliorarli"): una riga con icona e, a destra, il dato che conta. Regole pure, provate.

// "oggi", "domani", il giorno corto entro la settimana ("mer"), altrimenti la data corta ("12 dic"). Le date sono chiavi AAAA-MM-GG.
export function quandoCorto(data, oggi) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(data || "") || !/^\d{4}-\d{2}-\d{2}$/.test(oggi || "")) return "";
  const k = data.slice(0, 10);
  const giorni = Math.round((Date.parse(`${k}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / 86400000);
  if (giorni < 0) return "";
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  const d = new Date(`${k}T12:00:00Z`);
  if (giorni < 7) return d.toLocaleDateString("it-IT", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
}

// La prossima partita: "Inter–Atalanta · mer". Senza partita: "".
export function anteprimaPartita(next, oggi) {
  if (!next?.home || !next?.away) return "";
  const q = quandoCorto(next.date, oggi);
  return `${next.home}–${next.away}${q ? ` · ${q}` : ""}`;
}

// Il prossimo Gran Premio: "Abu Dhabi · dom" (via "Grand Prix" / "Gran Premio" dal nome). Senza gara: "".
export function anteprimaGara(next, oggi) {
  if (!next?.name) return "";
  const nome = String(next.name).replace(/\s*Grand Prix\s*$/i, "").replace(/^\s*Gran Premio\s+(d['’]|dell['’]|della\s+|dello\s+|del\s+|di\s+)?/i, "").trim() || next.name;
  const q = quandoCorto(next.date, oggi);
  return `${nome}${q ? ` · ${q}` : ""}`;
}

// Le abitudini di oggi: "2 su 5 oggi", "Tutte fatte", "" se non ce ne sono.
export function anteprimaAbitudini(fatte, totali) {
  if (!totali) return "";
  return fatte >= totali ? "Tutte fatte" : `${fatte || 0} su ${totali} oggi`;
}
