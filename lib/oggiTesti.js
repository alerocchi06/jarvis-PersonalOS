// I testi della Home "Oggi" della nuova struttura (5 dic 2026, uguale al prototipo approvato dall'utente). Regole pure, provate.

// La riga in cima: "Esame di Analisi 2 tra 4 giorni", "Lisbona domani", "Concerto oggi".
export function rigaTraguardo(t) {
  if (!t?.titolo) return "";
  const quando = t.giorni === 0 ? "oggi" : t.giorni === 1 ? "domani" : `tra ${t.giorni} giorni`;
  return `${t.tipo === "esame" ? "Esame di " : ""}${t.titolo} ${quando}`;
}

// Le ore di sonno scritte corte: 7.17 → "7 h 10", 8 → "8 h", null → "—".
export function oreSonno(ore) {
  if (ore == null || !Number.isFinite(Number(ore)) || Number(ore) <= 0) return "—";
  let h = Math.floor(Number(ore)), m = Math.round((Number(ore) - h) * 60);
  if (m === 60) { h += 1; m = 0; }
  return m ? `${h} h ${m}` : `${h} h`;
}

// Il sonno di stanotte: la riga di oggi, o (se non c'è ancora) quella di ieri. righe = [{ date, sleepHours }].
export function sonnoRecente(righe, oggi, ieri) {
  const di = (k) => (righe || []).find((r) => r?.date === k && r.sleepHours != null)?.sleepHours ?? null;
  return di(oggi) ?? di(ieri);
}

// I pallini della "tua giornata": gli impegni di oggi con un'ora (al massimo 5), e quale è il prossimo (o quello in corso).
export function tappeDelGiorno(eventi, adessoMs) {
  const conOra = (eventi || []).filter((e) => e?.start && !e.allDay).sort((a, b) => a.start.localeCompare(b.start));
  const iAdesso = conOra.findIndex((e) => new Date(e.end || e.start).getTime() >= adessoMs);
  const da = Math.max(0, Math.min(iAdesso < 0 ? conOra.length - 5 : iAdesso - 1, conOra.length - 5));
  return conOra.slice(da, da + 5).map((e, i) => ({ evento: e, adesso: da + i === iAdesso }));
}
