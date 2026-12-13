// Il viaggio completo (nov 2026, fase D punto 38): oltre a destinazione, date e lista bagagli, ogni viaggio ha un programma
// giorno per giorno, le prenotazioni (con i codici di conferma), un budget contro le spese fatte, il meteo previsto e un
// diario. Tutto vive dentro lo stesso oggetto del viaggio (profile.trips, un solo campo jsonb) senza nuove migrazioni.
// Qui sta la parte PURA: giorni del viaggio, ordinamenti, conti del budget, nomi dei codici meteo. Nessuna rete.
import { normalizzaVolo } from "./voli.js";

export const MAX_GIORNI = 31;

const GIORNO = 86400000;
const ts = (d) => Date.parse(`${d}T12:00:00Z`);
const chiave = (t) => new Date(t).toISOString().slice(0, 10);

// I giorni del viaggio, dal primo all'ultimo (al massimo 31). Con una sola data, è un giorno solo; senza date, vuoto.
export function giorniDelViaggio(from, to) {
  if (!from && !to) return [];
  const a = ts(from || to), b = ts(to || from);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return from ? [from] : [];
  const out = [];
  for (let t = a; t <= b && out.length < MAX_GIORNI; t += GIORNO) out.push(chiave(t));
  return out;
}

// Il programma raggruppato per giorno (anche quelli senza niente), con le voci in ordine di ora. Le voci di un giorno
// fuori dalle date del viaggio finiscono in "altri" invece di sparire.
export function programmaPerGiorno(programma = [], giorni = []) {
  const per = new Map(giorni.map((g) => [g, []]));
  const altri = [];
  for (const v of programma) (per.has(v.giorno) ? per.get(v.giorno) : altri).push(v);
  const ordina = (l) => l.slice().sort((x, y) => String(x.ora || "99:99").localeCompare(String(y.ora || "99:99")));
  return { giorni: giorni.map((g) => ({ giorno: g, voci: ordina(per.get(g)) })), altri: ordina(altri) };
}

export const totaleSpese = (spese = []) => Math.round(spese.reduce((s, x) => s + (Number(x.importo) || 0), 0) * 100) / 100;

// Il budget contro quello che hai speso: { speso, resta, perc, stato: "nessun-budget" | "ok" | "attenzione" | "sforato" }
export function statoBudget(budget, spese = []) {
  const speso = totaleSpese(spese);
  const b = Number(budget);
  if (!Number.isFinite(b) || b <= 0) return { speso, resta: null, perc: null, stato: "nessun-budget" };
  const perc = speso / b;
  return { speso, resta: Math.round((b - speso) * 100) / 100, perc, stato: perc > 1 ? "sforato" : perc >= 0.8 ? "attenzione" : "ok" };
}

// I codici meteo di Open-Meteo in parole.
const METEO = [[[0], "sereno"], [[1, 2], "poco nuvoloso"], [[3], "coperto"], [[45, 48], "nebbia"], [[51, 53, 55, 56, 57], "pioggerella"], [[61, 63, 65, 66, 67, 80, 81, 82], "pioggia"], [[71, 73, 75, 77, 85, 86], "neve"], [[95, 96, 99], "temporale"]];
export function etichettaMeteo(codice) {
  const c = Number(codice);
  for (const [codici, parola] of METEO) if (codici.includes(c)) return parola;
  return "variabile";
}

// La previsione di Open-Meteo (daily: time[], weather_code[], temperature_2m_max[], temperature_2m_min[], precipitation_probability_max[])
// per i giorni del viaggio che ci rientrano (la previsione arriva a circa 16 giorni da oggi).
export function previsioneViaggio(daily, giorni) {
  if (!daily?.time) return [];
  const out = [];
  for (const g of giorni) {
    const i = daily.time.indexOf(g);
    if (i === -1) continue;
    out.push({ giorno: g, parola: etichettaMeteo(daily.weather_code?.[i]), max: Math.round(daily.temperature_2m_max?.[i]), min: Math.round(daily.temperature_2m_min?.[i]), pioggia: daily.precipitation_probability_max?.[i] ?? null });
  }
  return out;
}

// Una voce del programma, delle prenotazioni, delle spese o del diario, ripulita (null se non valida).
const testo = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
export function nuovaVoce(tipo, d = {}) {
  const id = d.id || (typeof crypto !== "undefined" ? crypto.randomUUID() : String(Math.random()));
  if (tipo === "programma") {
    const t = testo(d.testo, 140);
    if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(d.giorno || "")) return null;
    return { id, giorno: d.giorno, ora: /^([01]\d|2[0-3]):[0-5]\d$/.test(d.ora || "") ? d.ora : null, testo: t };
  }
  if (tipo === "prenotazione") {
    const t = testo(d.titolo, 100);
    if (!t) return null;
    const kind = ["volo", "treno", "alloggio", "auto", "attività", "altro"].includes(d.tipo) ? d.tipo : "altro";
    const codice = testo(d.codice, 40) || null;
    const data = /^\d{4}-\d{2}-\d{2}$/.test(d.data || "") ? d.data : null;
    const base = { id, tipo: kind, titolo: t, codice, data };
    if (kind === "volo" && (d.volo || d.compagnia || d.numeroVolo || d.ora || d.terminal || typeof d.postoSelezionato === "boolean")) {
      base.volo = normalizzaVolo({
        titolo: t,
        codice,
        data,
        ...(d.volo && typeof d.volo === "object" ? d.volo : {}),
        ...(d.compagnia ? { compagnia: d.compagnia } : {}),
        ...(d.numeroVolo ? { numeroVolo: d.numeroVolo } : {}),
        ...(d.ora ? { ora: d.ora } : {}),
        ...(d.terminal ? { terminal: d.terminal } : {}),
        ...(typeof d.postoSelezionato === "boolean" ? { postoSelezionato: d.postoSelezionato } : {}),
      });
    }
    return base;
  }
  if (tipo === "spesa") {
    const t = testo(d.testo, 100), imp = Number(String(d.importo ?? "").replace(",", "."));
    return t && Number.isFinite(imp) && imp > 0 && imp < 1_000_000 ? { id, testo: t, importo: Math.round(imp * 100) / 100 } : null;
  }
  if (tipo === "diario") {
    const t = testo(d.testo, 600);
    return t && /^\d{4}-\d{2}-\d{2}$/.test(d.data || "") ? { id, data: d.data, testo: t } : null;
  }
  return null;
}
