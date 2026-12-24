import { getDateKey } from "./date.js";
import { isoDaRoma, GIORNI } from "./importaPiano.js";
import { eventiUniversita } from "./calendarioUni.js";

const ora = minuti => [Math.floor(minuti / 60), minuti % 60].map(n => String(n).padStart(2, "0")).join(":");

// Anteprima in sola lettura. Anche gli impegni lunghi bloccano lo studio.
export function agendaStudio({ cal, propri, uni, adesso }, finoAl) {
  if (!Array.isArray(cal?.events) || cal.errors?.length || !Array.isArray(propri)) {
    throw new Error("Calendario incompleto");
  }
  const oggi = getDateKey(new Date(adesso));
  const base = Date.parse(oggi + "T12:00:00Z");
  const lunediZero = (new Date(base).getUTCDay() + 6) % 7;
  const data = i => new Date(base + i * 86400000).toISOString().slice(0, 10);
  const a = finoAl || data(6 - lunediZero);
  const lezioni = uni ? eventiUniversita(uni, { da: oggi, a, oggi }) : [];
  const occupati = [...cal.events, ...propri, ...lezioni].map(e => {
    const da = Date.parse(e.start);
    let fine = e.end ? Date.parse(e.end) : da;
    if (!Number.isFinite(da) || !Number.isFinite(fine) || fine < da) throw new Error("Orario non valido");
    if (fine === da) fine += e.allDay ? 86400000 : 3600000;
    return [da, fine];
  });
  const libera = (inizio, minuti = 60) => inizio >= adesso && !occupati.some(([s, f]) => s < inizio + minuti * 60000 && f > inizio);
  return { oggi, a, data, lunediZero, libera };
}

export function anteprimaStudio(dati, limite = null) {
  const { data, lunediZero, libera } = agendaStudio(dati);
  const sessioni = [];
  let riserva;
  for (let i = 0; i + lunediZero < 7 && sessioni.length < 2; i++) {
    const giorno = data(i);
    if (limite && giorno >= limite) break;
    let prima;
    for (let m = 9 * 60; m <= 18 * 60; m += 15) {
      const inizio = Date.parse(isoDaRoma(giorno, ora(m)));
      if (!libera(inizio)) continue;
      const proposta = { data: giorno, giorno: GIORNI[lunediZero + i], dalle: ora(m), alle: ora(m + 60) };
      if (prima) {
        riserva = proposta;
        break;
      }
      sessioni.push(proposta);
      if (sessioni.length === 2) break;
      prima = proposta;
      m += 60; // più un quarto d'ora di pausa prima della seconda nello stesso giorno
    }
  }
  if (sessioni.length === 1 && riserva) sessioni.push(riserva);
  return { stato: "Anteprima, nessuna sessione salvata", destinazione: "Calendario Jarvis", sessioni };
}

// Verifica proprio la fascia mostrata, anche se nel frattempo se ne è liberata una prima.
export function appuntamentoStudio({ data, dalle, materia, id, limite, universita }, dati) {
  if (limite && data >= limite) return null;
  if (universita && JSON.stringify(universita) !== JSON.stringify(dateUniversita(dati, materia))) return null;
  const { oggi, a, libera } = agendaStudio(dati);
  if (data < oggi || data > a || !/^(?:(?:09|1[0-7]):(?:00|15|30|45)|18:00)$/.test(dalle)) return null;
  const start = isoDaRoma(data, dalle);
  const ms = Date.parse(start);
  if (!libera(ms)) return null;
  return { id, title: "Studio · " + materia, start, end: new Date(ms + 3600000).toISOString(),
    source: "studio-jarvis", createdAt: new Date(dati.adesso).toISOString() };
}

function dateUniversita(dati, materia) {
  const chiave = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  const oggi = getDateKey(new Date(dati.adesso));
  return [...new Set((dati.uni?.exams || [])
    .filter(e => chiave(e.subject) === chiave(materia) && e.date >= oggi)
    .map(e => e.date))].sort();
}

export function verificaAppello(dati, materia, dateExcel = [], dataScelta) {
  const valida = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  const universita = dateUniversita(dati, materia);
  if (!Array.isArray(dateExcel) || dateExcel.length > 30 || !dateExcel.every(valida) || !universita.every(valida)) {
    return { errore: "Controlla le date dell’appello prima di pianificare." };
  }
  const date = [...new Set([...dateExcel, ...universita])].sort();
  const oggi = getDateKey(new Date(dati.adesso));
  if (dataScelta && !date.includes(dataScelta)) return { errore: "L’appello è cambiato. Ripeti la richiesta." };
  if (date.length > 1 && !dataScelta) {
    return { opzioni: date.map(data => ({
      data, fonte: [dateExcel.includes(data) && "Excel", universita.includes(data) && "Università"].filter(Boolean).join(" e "),
      passata: data <= oggi,
    })) };
  }
  const limite = dataScelta || date[0] || null;
  if (limite && limite <= oggi) return { errore: "L’appello è oggi o è già passato. Indica una data futura." };
  return { limite, universita };
}
