// Validazione e descrizione pura per creare, spostare o cancellare eventi del calendario (Jarvis + Google Calendar).
// Converte sempre data e ora italiane (Europe/Rome) in ISO UTC tramite isoDaRoma (lib/importaPiano.js).
// Provata in tests/azioniCalendario.test.mjs.
import { isoDaRoma } from "./importaPiano.js";

const DATA_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function calcolaIntervallo({ data, ora, durataMin = 60 }) {
  const d = typeof data === "string" ? data.trim() : "";
  const o = typeof ora === "string" ? ora.trim() : "";
  if (!DATA_RE.test(d)) return { errore: "Serve la data nel formato AAAA-MM-GG." };
  if (!ORA_RE.test(o)) return { errore: "Serve l'ora nel formato HH:MM (es. 16:00)." };
  const startIso = isoDaRoma(d, o);
  const startMs = Date.parse(startIso);
  if (Number.isNaN(startMs)) return { errore: "Data o ora non valida." };
  const mins = Math.max(15, Math.min(720, Math.round(Number(durataMin) || 60)));
  const endIso = new Date(startMs + mins * 60000).toISOString();
  return { start: startIso, end: endIso };
}

export function validaCreaEvento({ titolo, data, ora, durata_min = 60 } = {}) {
  const cleanTitle = typeof titolo === "string" ? titolo.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  if (!cleanTitle) return { errore: "Serve il titolo dell'appuntamento." };
  const intv = calcolaIntervallo({ data, ora, durataMin: durata_min });
  if (intv.errore) return intv;
  return { azione: "crea", titolo: cleanTitle, start: intv.start, end: intv.end };
}

export function validaSpostaEvento({ titolo = null, data, ora, durata_min = null, durataOriginaleMs = 60 * 60 * 1000 } = {}) {
  const defaultMin = Math.max(15, Math.min(720, Math.round((Number(durataOriginaleMs) || 3600000) / 60000)));
  const intv = calcolaIntervallo({ data, ora, durataMin: durata_min || defaultMin });
  if (intv.errore) return intv;
  const cleanTitle = typeof titolo === "string" && titolo.trim() ? titolo.replace(/\s+/g, " ").trim().slice(0, 160) : null;
  return { azione: "sposta", titolo: cleanTitle, start: intv.start, end: intv.end };
}

function fmtRoma(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const giorno = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "short", day: "numeric", month: "short" }).format(d);
  const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return { giorno, ora };
}

export function descriviAzioneCalendario({ azione, titolo, start, end = null }) {
  const s = fmtRoma(start);
  const e = end ? fmtRoma(end) : null;
  const fascia = e ? `${s.giorno}, ${s.ora}–${e.ora}` : `${s.giorno}, ${s.ora}`;
  if (azione === "crea") return `Crea su calendario: ${titolo} · ${fascia}`;
  if (azione === "sposta") return `Sposta evento: ${titolo} → ${fascia}`;
  if (azione === "cancella") return `Cancella evento: ${titolo} (${s.giorno}, ${s.ora})`;
  return `${titolo} · ${fascia}`;
}
