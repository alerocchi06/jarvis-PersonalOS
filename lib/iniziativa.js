// Mark X · Iniziativa: suggerimenti contestuali discreti per la Home,
// frequenza a 3 livelli (Poco / Normale / Spento) e silenzio manuale o automatico
// (notte, lezione o impegno in corso). Tutto puro sui dati già caricati: zero AI, zero rete.
import { istanteLocale } from "./date.js";
import { soloOra as soloOraDefault } from "./tempo.js";
import { titoloBreve } from "./titoloBreve.js";
import { eEventoPrioritarioJarvis, pulisciTitoloPrioritario } from "./calendarioPriorita.js";

export const LIVELLI_INIZIATIVA = ["poco", "normale", "spento"];
export const ETICHETTE_LIVELLO = { poco: "Poco", normale: "Normale", spento: "Spento" };
export const CHIAVE_STORAGE_INIZIATIVA = "jarvis:iniziativa:v1";

const DURATA_EVENTO_DEFAULT_MS = 45 * 60000;

const tronca = (t, n) => {
  const s = String(t || "").trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};

// "AAAA-MM-GG" → giorno successivo "AAAA-MM-GG" (gestisce fine mese, fine anno e anni bisestili).
export function giornoSuccessivo(oggi) {
  const m = String(oggi || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const anno = Number(m[1]);
  const mese = Number(m[2]);
  const giorno = Number(m[3]);
  const verifica = new Date(Date.UTC(anno, mese - 1, giorno));
  if (verifica.getUTCFullYear() !== anno || verifica.getUTCMonth() !== mese - 1 || verifica.getUTCDate() !== giorno) return null;
  const prossimo = new Date(Date.UTC(anno, mese - 1, giorno + 1));
  return prossimo.toISOString().slice(0, 10);
}

// Calcola il timestamp (ms) di fine silenzio manuale: "2h" o "domani" (alle 08:00 italiane).
export function calcolaSilenzioFino(modalita, adessoMs, oggi) {
  if (!Number.isFinite(adessoMs)) return null;
  if (modalita === "2h") return adessoMs + 2 * 3600000;
  if (modalita === "domani") {
    const dom = giornoSuccessivo(oggi);
    if (!dom) return null;
    const [anno, mese, giorno] = dom.split("-").map(Number);
    return istanteLocale(anno, mese, giorno, 8, 0).getTime();
  }
  return null;
}

// Restituisce l'evento di oggi (non tutto il giorno) attualmente in corso, oppure null.
export function eventoInCorso(eventiOggi = [], adessoMs) {
  if (!Array.isArray(eventiOggi) || !Number.isFinite(adessoMs)) return null;
  for (const e of eventiOggi) {
    if (!e || e.allDay || !e.start) continue;
    const inizio = new Date(e.start).getTime();
    if (!Number.isFinite(inizio)) continue;
    const fineLetta = e.end ? new Date(e.end).getTime() : NaN;
    const fine = Number.isFinite(fineLetta) && fineLetta > inizio ? fineLetta : inizio + DURATA_EVENTO_DEFAULT_MS;
    if (inizio <= adessoMs && adessoMs < fine) return e;
  }
  return null;
}

// Dice se in questo momento Jarvis deve restare in silenzio e perché.
export function statoSilenzio({ livello = "normale", silenzioFino = null, ora, adessoMs, eventiOggi = [], lezione = null } = {}) {
  if (livello === "spento") return { silenzioso: true, motivo: "spento", etichetta: "Spento" };
  if (Number.isFinite(silenzioFino) && Number.isFinite(adessoMs) && silenzioFino > adessoMs) {
    return { silenzioso: true, motivo: "manuale", etichetta: "In silenzio", fino: silenzioFino };
  }
  if (Number.isFinite(ora) && (ora >= 22 || ora < 7)) {
    return { silenzioso: true, motivo: "notte", etichetta: "Silenzio notturno" };
  }
  if (lezione?.stato === "adesso") {
    return { silenzioso: true, motivo: "lezione", etichetta: "In lezione" };
  }
  if (eventoInCorso(eventiOggi, adessoMs)) {
    return { silenzioso: true, motivo: "impegno", etichetta: "In un impegno" };
  }
  return { silenzioso: false, motivo: null, etichetta: null };
}

// Sceglie i suggerimenti contestuali per la Home, ordinati per utilità e filtrati per livello, silenzio e privacy.
export function suggerimentiIniziativa({
  oggi = "",
  ora = null,
  adessoMs = null,
  fase = null,
  livello = "normale",
  silenzioFino = null,
  chiusi = [],
  privato = false,
  meteo = null,
  eventiOggi = [],
  lezione = null,
  daFare = [],
  ritardo = 0,
  esame = null,
  giorniAdEsame = null,
  carte = 0,
  vociStudio = [],
  pasto = null,
  acqua = null,
  sum = null,
  soloOra = soloOraDefault,
} = {}) {
  const livelloValido = LIVELLI_INIZIATIVA.includes(livello) ? livello : "normale";
  const silenzio = statoSilenzio({ livello: livelloValido, silenzioFino, ora, adessoMs, eventiOggi, lezione });
  if (silenzio.silenzioso) return { silenzio, suggerimenti: [] };

  const candidati = [];
  const giorno = String(oggi || "");

  // 0. Evento prioritario marcato "Jarvis" (o "!") oggi: massima priorità negli Spunti (entro 3 ore o tutto il giorno)
  let chiavePrioritarioUsata = null;
  if (Array.isArray(eventiOggi) && Number.isFinite(adessoMs)) {
    const prioritario = eventiOggi
      .filter((e) => e && eEventoPrioritarioJarvis(e))
      .map((e) => ({
        e,
        min: e.allDay || !e.start ? 0 : Math.round((new Date(e.start).getTime() - adessoMs) / 60000),
      }))
      .filter(({ e, min }) => e.allDay || (Number.isFinite(min) && min >= 5 && min <= 180))
      .sort((a, b) => a.min - b.min)[0];
    if (prioritario) {
      const titolo = tronca(titoloBreve(pulisciTitoloPrioritario(prioritario.e.title)), 36);
      const orario = prioritario.e.allDay ? "" : soloOra(prioritario.e.start);
      chiavePrioritarioUsata = prioritario.e.id || prioritario.e.start;
      candidati.push({
        chiave: `jarvis-cal:${chiavePrioritarioUsata}`,
        priorita: 1,
        icona: "★",
        testo: prioritario.e.allDay
          ? `Priorità Jarvis oggi: ${titolo}.`
          : `Priorità Jarvis tra ${prioritario.min} min: ${titolo}${orario ? ` (${orario})` : ""}.`,
        azione: { tipo: "giornata", etichetta: "Agenda" },
      });
    }
  }

  // 1. Impegno in arrivo tra 10 e 50 minuti
  if (Array.isArray(eventiOggi) && Number.isFinite(adessoMs)) {
    const imminente = eventiOggi
      .filter((e) => e && !e.allDay && e.start && (e.id || e.start) !== chiavePrioritarioUsata)
      .map((e) => ({ e, min: Math.round((new Date(e.start).getTime() - adessoMs) / 60000) }))
      .filter(({ min }) => Number.isFinite(min) && min >= 10 && min <= 50)
      .sort((a, b) => a.min - b.min)[0];
    if (imminente) {
      const titolo = tronca(titoloBreve(imminente.e.title), 36);
      const orario = soloOra(imminente.e.start);
      candidati.push({
        chiave: `impegno:${imminente.e.id || imminente.e.start}`,
        priorita: 2,
        icona: "📅",
        testo: `Tra ${imminente.min} min hai ${titolo}${orario ? ` (${orario})` : ""}.`,
        azione: { tipo: "giornata", etichetta: "Agenda" },
      });
    }
  }

  // 2. Task in ritardo
  const nRitardo = Number(ritardo) > 0
    ? Number(ritardo)
    : (Array.isArray(daFare) ? daFare.filter((t) => t?.fascia === "in-ritardo").length : 0);
  if (nRitardo > 0) {
    candidati.push({
      chiave: `ritardo:${giorno}`,
      priorita: 2,
      icona: "⚡",
      testo: nRitardo === 1 ? "Hai 1 task in ritardo: chiudilo o spostalo così non pesa." : `Hai ${nRitardo} task in ritardo: chiudili o spostali così non pesano.`,
      azione: { tipo: "schermata", target: "crm", etichetta: "Apri task" },
    });
  }

  // 3. Esame vicino (entro 7 giorni)
  const haEsameVicino = Boolean(esame?.subject && Number.isFinite(giorniAdEsame) && giorniAdEsame >= 0 && giorniAdEsame <= 7);
  if (haEsameVicino) {
    const quando = giorniAdEsame === 0 ? "oggi" : giorniAdEsame === 1 ? "domani" : `tra ${giorniAdEsame} giorni`;
    candidati.push({
      chiave: `esame:${esame.date || giorno}:${esame.subject}`,
      priorita: 2,
      icona: "🎓",
      testo: `${tronca(esame.subject, 30)}: esame ${quando}. Punta sulle parti chiave.`,
      azione: { tipo: "schermata", target: "universita", etichetta: "Studio" },
    });
  }

  // 4. Pasto della dieta nella sua fascia (pranzo o cena)
  if (!privato && pasto && !pasto.fatto && (fase === "pranzo" || fase === "cena")) {
    candidati.push({
      chiave: `pasto:${giorno}:${pasto.chiave}`,
      priorita: 2,
      icona: "🍽",
      testo: `È ora di ${String(pasto.nome || fase).toLowerCase()}: puoi segnarlo con un tocco.`,
      azione: { tipo: "cibo", etichetta: "Apri cibo" },
      privato: true,
    });
  }

  // 5. Pioggia in arrivo nelle prossime 3 ore
  if (meteo && Number.isFinite(Number(meteo.rainHour)) && Number.isFinite(ora)) {
    const hPioggia = Number(meteo.rainHour);
    if (hPioggia >= ora && hPioggia <= ora + 3) {
      candidati.push({
        chiave: `pioggia:${giorno}:${hPioggia}`,
        priorita: 2,
        icona: "🌧",
        testo: `Pioggia prevista verso le ${String(hPioggia).padStart(2, "0")}:00: prendi l'ombrello se esci.`,
      });
    }
  }

  // 6. Carte di ripasso (FSRS)
  const nCarte = Number(carte) || 0;
  if (nCarte >= 5) {
    candidati.push({
      chiave: `ripasso:${giorno}`,
      priorita: nCarte >= 15 ? 2 : 1,
      icona: "🗂",
      testo: `Hai ${nCarte} carte da ripassare oggi: bastano pochi minuti.`,
      azione: { tipo: "schermata", target: "universita", etichetta: "Ripassa" },
    });
  }

  // 7. Blocchi di studio rimasti oggi (se non c'è già l'avviso esame vicino)
  const studioAperto = Array.isArray(vociStudio) ? vociStudio.filter((v) => v && v.stato !== "fatto") : [];
  if (!haEsameVicino && studioAperto.length > 0 && (!Number.isFinite(ora) || ora >= 9)) {
    const prima = studioAperto[0];
    const etichetta = prima.materia ? ` (${tronca(prima.materia, 24)})` : "";
    candidati.push({
      chiave: `studio:${giorno}`,
      priorita: 1,
      icona: "📚",
      testo: studioAperto.length === 1 ? `Ti resta 1 blocco di studio oggi${etichetta}.` : `Ti restano ${studioAperto.length} blocchi di studio oggi${etichetta}.`,
      azione: { tipo: "schermata", target: "universita", etichetta: "Studio" },
    });
  }

  // 8. Acqua indietro nel pomeriggio/sera
  if (!privato && acqua && Number(acqua.obiettivo) > 0 && Number.isFinite(ora) && ora >= 14 && ora < 21) {
    const val = Number(acqua.valore) || 0;
    const obj = Number(acqua.obiettivo);
    if (val < Math.ceil(obj * 0.5)) {
      candidati.push({
        chiave: `acqua:${giorno}`,
        priorita: 1,
        icona: "💧",
        testo: `Sei a ${val} su ${obj} bicchieri d'acqua: bevine uno adesso.`,
        azione: { tipo: "acqua", etichetta: "+1 bicchiere" },
        privato: true,
      });
    }
  }

  // 9. Abitudini rimaste la sera (18–21)
  if (!privato && sum && Number(sum.habitsTotal) > 0 && Number.isFinite(ora) && ora >= 18 && ora < 22) {
    const mancano = Number(sum.habitsTotal) - (Number(sum.habitsDone) || 0);
    if (mancano > 0) {
      candidati.push({
        chiave: `abitudini:${giorno}`,
        priorita: 1,
        icona: "✨",
        testo: mancano === 1 ? "Ti manca 1 abitudine per chiudere bene la giornata." : `Ti mancano ${mancano} abitudini per chiudere bene la giornata.`,
        azione: { tipo: "schermata", target: "corpo", etichetta: "Abitudini" },
        privato: true,
      });
    }
  }

  const setChiusi = new Set(Array.isArray(chiusi) ? chiusi : []);
  const minPriorita = livelloValido === "poco" ? 2 : 1;
  const maxElementi = livelloValido === "poco" ? 1 : 2;

  const filtrati = candidati
    .filter((c) => c.priorita >= minPriorita && !setChiusi.has(c.chiave))
    .sort((a, b) => b.priorita - a.priorita)
    .slice(0, maxElementi);

  return { silenzio, suggerimenti: filtrati };
}

export function normalizzaStatoIniziativa(raw, oggi = null) {
  const base = raw && typeof raw === "object" ? raw : {};
  const livello = LIVELLI_INIZIATIVA.includes(base.livello) ? base.livello : "normale";
  const silenzioFino = typeof base.silenzioFino === "number" && Number.isFinite(base.silenzioFino) ? base.silenzioFino : null;
  const data = typeof oggi === "string" && oggi ? oggi : null;
  const stessoGiorno = data ? base.dataChiusi === data : Boolean(base.dataChiusi);
  const chiusiOggi = stessoGiorno && Array.isArray(base.chiusiOggi)
    ? base.chiusiOggi.filter((x) => typeof x === "string" && x).slice(0, 40)
    : [];
  return { livello, silenzioFino, chiusiOggi, dataChiusi: data || (typeof base.dataChiusi === "string" ? base.dataChiusi : null) };
}

function prendiStorage(storage) {
  if (storage) return storage;
  try { return typeof globalThis !== "undefined" ? globalThis.localStorage : null; } catch { return null; }
}

export function leggiStatoIniziativa(oggi = null, storage = null) {
  const st = prendiStorage(storage);
  if (!st) return normalizzaStatoIniziativa(null, oggi);
  try {
    const testo = st.getItem(CHIAVE_STORAGE_INIZIATIVA);
    return normalizzaStatoIniziativa(testo ? JSON.parse(testo) : null, oggi);
  } catch {
    return normalizzaStatoIniziativa(null, oggi);
  }
}

export function salvaStatoIniziativa(stato, storage = null) {
  const st = prendiStorage(storage);
  if (!st) return false;
  try {
    st.setItem(CHIAVE_STORAGE_INIZIATIVA, JSON.stringify(stato));
    return true;
  } catch {
    return false;
  }
}
