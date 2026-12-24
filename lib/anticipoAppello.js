import { agendaStudio } from "./sessioniStudio.js";
import { getDateKey, formatLocal } from "./date.js";
import { isoDaRoma } from "./importaPiano.js";

const nome = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const giorno = ms => getDateKey(new Date(ms));
const domenica = key => new Date(key + "T12:00Z").getUTCDay() === 0;
const sposta = (key, n) => new Date(Date.parse(key + "T12:00Z") + n * 86400000).toISOString().slice(0, 10);
const valida = key => /^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(Date.parse(key)) && sposta(key, 0) === key;

// Simulazione: non cambia né la data dell'esame né gli appuntamenti.
export function anticipoAppello(dati, richiesta) {
  return pianoAppello(dati, richiesta).quadro;
}

// Gli identificativi restano sul server e non vengono inviati ai bot.
export function pianoAppello(dati, richiesta) {
  const modifiche = [];
  const quadro = calcola(dati, richiesta, modifiche);
  return { quadro, modifiche };
}

function calcola(dati, { materia, anticipoGiorni, dataOriginale, domenicaLibera = true }, modifiche) {
  const oggi = giorno(dati.adesso);
  if (!nome(materia) || !Number.isInteger(anticipoGiorni) || anticipoGiorni < 1 || anticipoGiorni > 60 || typeof domenicaLibera !== "boolean") {
    return { chiarimento: "Quale materia e di quanti giorni è anticipato l’appello?" };
  }
  const esami = (dati.uni?.exams || []).filter(e => nome(e.subject) === nome(materia) && valida(e.date) && e.date >= oggi);
  const date = [...new Set(esami.map(e => e.date))].sort();
  if (dataOriginale ? !date.includes(dataOriginale) : date.length !== 1) return { chiarimento: date.length ? "Quale appello intendi?" : "Non trovo un appello futuro per questa materia.", date };
  const originale = dataOriginale || date[0];
  const nuova = sposta(originale, -anticipoGiorni);
  if (nuova <= oggi || nuova > sposta(oggi, 60)) return { chiarimento: "Serve una data futura entro 60 giorni per verificare il calendario." };
  const { libera } = agendaStudio(dati, nuova);
  const interessate = [];
  let invariate = 0;
  for (const e of dati.propri) {
    if (e.source !== "studio-jarvis" || nome(e.title) !== nome("Studio · " + materia)) continue;
    const start = Date.parse(e.start);
    const end = Date.parse(e.end);
    if (start < dati.adesso || giorno(start) >= originale) continue;
    if (giorno(end - 1) < nuova && !(domenicaLibera && domenica(giorno(start)))) { invariate++; continue; }
    interessate.push({ evento: e, start, minuti: (end - start) / 60000 });
  }
  const base = { stato: "Simulazione, calendario invariato", materia, originale, nuova, invariate, domenicaLibera,
    fonte: "Università per la data originale, anticipo indicato nella richiesta", orario: "09:00–19:00, fino al giorno prima dell’appello" };
  if (!interessate.length) return { ...base, spostamenti: [], minutiMancanti: 0 };
  const durata = interessate[0].minuti;
  if (!Number.isInteger(durata) || durata < 15 || durata > 600 || interessate.some(e => e.minuti !== durata)) {
    return { ...base, chiarimento: "Le sessioni hanno durate diverse o non valide. Quale durata vuoi usare?" };
  }
  interessate.sort((a,b) => a.start - b.start);
  const spostamenti = [];
  // A parità di durata, scegliere il primo intervallo che termina prima massimizza il numero di sessioni.
  for (let data = oggi; data < nuova && spostamenti.length < interessate.length; data = sposta(data, 1)) {
    if (domenicaLibera && domenica(data)) continue;
    const fine = Date.parse(isoDaRoma(data, "19:00"));
    for (let t = Date.parse(isoDaRoma(data, "09:00")); t + durata * 60000 <= fine && spostamenti.length < interessate.length; t += 900000) {
      if (!libera(t, durata)) continue;
      const { id, title, start, end, createdAt, appleEventUrl } = interessate[spostamenti.length].evento;
      modifiche.push({
        prima: { id, title, start, end, createdAt },
        dopo: { start: new Date(t).toISOString(), end: new Date(t + durata * 60000).toISOString() },
        collegata: Boolean(appleEventUrl),
      });
      spostamenti.push({ da: formatLocal(interessate[spostamenti.length].start), a: formatLocal(t), minuti: durata });
      t += (Math.ceil(durata / 15) - 1) * 900000;
    }
  }
  const minutiMancanti = (interessate.length - spostamenti.length) * durata;
  return { ...base, spostamenti, minutiMancanti,
    senzaPosto: interessate.slice(spostamenti.length).map(e => formatLocal(e.start)),
    ...(minutiMancanti ? { chiarimento: "Quale limite puoi cambiare per recuperare il tempo mancante?" } : {}) };
}

// Verifica la fascia esatta mostrata. Le altre proposte possono già essere state accettate.
export function spostamentoValido(dati, { prima, dopo, materia, originale, nuova }, annulla) {
  const attuale = dati.propri.find(e => e.id === prima.id);
  if (!attuale || attuale.source !== "studio-jarvis" || attuale.appleEventUrl ||
      attuale.title !== prima.title || attuale.createdAt !== prima.createdAt ||
      Date.parse(attuale.start) !== Date.parse(prima.start) || Date.parse(attuale.end) !== Date.parse(prima.end) ||
      Date.parse(prima.start) <= dati.adesso) return false;
  if (!annulla && !dati.uni?.exams?.some(e => nome(e.subject) === nome(materia) && e.date === originale)) return false;
  const inizio = Date.parse(dopo.start);
  const fine = Date.parse(dopo.end);
  const ultimo = giorno(fine - 1);
  if (!annulla && ultimo >= nuova) return false;
  const agenda = agendaStudio({ ...dati, propri: dati.propri.filter(e => e.id !== prima.id) }, ultimo);
  if (ultimo > sposta(agenda.oggi, 59)) return false;
  return agenda.libera(inizio, (fine - inizio) / 60000);
}
