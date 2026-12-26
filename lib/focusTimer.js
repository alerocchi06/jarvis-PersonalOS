// Logica pura per il Timer Focus rapido (Pomodoro 25/50/15 min + pausa 5 min).
// Sopravvive al cambio scheda e ricarica pagina tramite timestamp di fine (fineMs) in localStorage.

export const FOCUS_STORAGE_KEY = "jarvis:focus-timer";

export const PRESET_FOCUS = [
  { id: "sprint", nome: "15 min", minuti: 15 },
  { id: "studio", nome: "25 min", minuti: 25 },
  { id: "profondo", nome: "50 min", minuti: 50 },
  { id: "pausa", nome: "Pausa 5", minuti: 5 },
];

export function creaSessioneFocus(minuti = 25, { etichetta = "Focus", adessoMs = Date.now() } = {}) {
  const m = Math.max(1, Math.min(180, Math.round(Number(minuti) || 25)));
  return {
    attivo: true,
    etichetta: String(etichetta || "Focus").trim().slice(0, 60) || "Focus",
    minuti: m,
    inizioMs: adessoMs,
    fineMs: adessoMs + m * 60_000,
    pausaRimastiMs: null,
  };
}

export function statoFocus(sessione, adessoMs = Date.now()) {
  if (!sessione || typeof sessione !== "object") {
    return { stato: "fermo", rimastiMs: 0, perc: 0, testo: "00:00" };
  }
  const totaleMs = Math.max(60_000, (Number(sessione.minuti) || 25) * 60_000);
  if (!sessione.attivo && Number.isFinite(sessione.pausaRimastiMs) && sessione.pausaRimastiMs > 0) {
    const rimastiMs = Math.min(totaleMs, sessione.pausaRimastiMs);
    return {
      stato: "pausa",
      rimastiMs,
      perc: Math.max(0, Math.min(100, Math.round(((totaleMs - rimastiMs) / totaleMs) * 100))),
      testo: formattaMinSec(rimastiMs),
    };
  }
  if (!sessione.attivo || !Number.isFinite(sessione.fineMs)) {
    return { stato: "fermo", rimastiMs: 0, perc: 0, testo: "00:00" };
  }
  const rimastiMs = Math.max(0, sessione.fineMs - adessoMs);
  if (rimastiMs === 0) {
    return { stato: "finito", rimastiMs: 0, perc: 100, testo: "00:00" };
  }
  return {
    stato: "in_corso",
    rimastiMs,
    perc: Math.max(0, Math.min(100, Math.round(((totaleMs - rimastiMs) / totaleMs) * 100))),
    testo: formattaMinSec(rimastiMs),
  };
}

export function mettiInPausaFocus(sessione, adessoMs = Date.now()) {
  const s = statoFocus(sessione, adessoMs);
  if (s.stato !== "in_corso") return sessione;
  return { ...sessione, attivo: false, fineMs: null, pausaRimastiMs: s.rimastiMs };
}

export function riprendiFocus(sessione, adessoMs = Date.now()) {
  if (!sessione || !Number.isFinite(sessione.pausaRimastiMs) || sessione.pausaRimastiMs <= 0) return sessione;
  return { ...sessione, attivo: true, fineMs: adessoMs + sessione.pausaRimastiMs, pausaRimastiMs: null };
}

export function formattaMinSec(ms) {
  const secTot = Math.ceil(Math.max(0, Number(ms) || 0) / 1000);
  const mm = Math.floor(secTot / 60);
  const ss = secTot % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
