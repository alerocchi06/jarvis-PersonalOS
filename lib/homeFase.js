// La Home che cambia con l'ora (10 nov 2026): cinque momenti — mattina, pranzo, pomeriggio, cena, notte — e per ognuno cosa mettere
// in cima. Tutto da codice, nessuna AI e nessuna chiamata: sono regole sui tuoi dati. Pura: l'ora e i dati arrivano da fuori.
import { fixedMealsForGymTime } from "./dietPlan.js";

// L'ora intera nel fuso dell'utente (0–23) → il momento della giornata.
export function faseDelGiorno(ora) {
  const h = Number(ora);
  if (h >= 5 && h < 11) return "mattina";
  if (h >= 11 && h < 15) return "pranzo";
  if (h >= 15 && h < 19) return "pomeriggio";
  if (h >= 19 && h < 22) return "cena";
  if (h >= 22) return "notte";   // 22–24: si chiude la giornata
  return "tardi";                // 0–5: la giornata nuova è appena iniziata, non c'è niente da chiudere: si guarda avanti
}

export const NOME_FASE = { mattina: "Mattina", pranzo: "Pranzo", pomeriggio: "Pomeriggio", cena: "Cena", notte: "Sera", tardi: "Notte" };

// Quale pasto della dieta spetta a questo momento: colazione al mattino, pranzo a pranzo, lo spuntino nel pomeriggio, cena a cena;
// di notte niente. dieta: profile.dietPlan; gym: profile.gymSchedule; giornoSettimana: "lunedi"…; pasti: i pasti di oggi
// ([{ dietMealKey, calories }]). Restituisce { chiave, nome, testo, fatto, kcal } o null (nessuna dieta o niente di previsto).
const NOMI_PASTI = { colazione: "Colazione", pranzo: "Pranzo", spuntinoPomeriggio: "Spuntino", cena: "Cena" };
const CHIAVE_PER_FASE = { mattina: "colazione", pranzo: "pranzo", pomeriggio: "spuntinoPomeriggio", cena: "cena" };
export function pastoDellaFase(fase, { dieta, gym, giornoSettimana, pasti = [] } = {}) {
  const chiave = CHIAVE_PER_FASE[fase];
  if (!chiave || !dieta?.fixed) return null;
  const fissi = fixedMealsForGymTime(dieta.fixed, gym?.[giornoSettimana] || "riposo");
  const testo = chiave === "colazione" ? fissi.colazione : chiave === "spuntinoPomeriggio" ? fissi.spuntinoPomeriggio : dieta.weekly?.[giornoSettimana]?.[chiave];
  if (typeof testo !== "string" || !testo.trim()) return null;
  const registrato = (pasti || []).find((p) => p?.dietMealKey === chiave);
  return { chiave, nome: NOMI_PASTI[chiave], testo: testo.trim(), fatto: Boolean(registrato), kcal: registrato?.calories ?? null };
}

// Il primo pasto della dieta ancora da segnare, dal momento attuale in poi (la scheda Cibo lo propone con un tocco). Di notte: nessuno.
const FASI_PASTI = ["mattina", "pranzo", "pomeriggio", "cena"];
export function prossimoPastoDaFare(fase, contesto) {
  const da = FASI_PASTI.indexOf(fase);
  if (da < 0) return null;
  for (const f of FASI_PASTI.slice(da)) {
    const p = pastoDellaFase(f, contesto);
    if (p && !p.fatto) return p;
  }
  return null;
}

// L'ordine dei riquadri per momento: il primo è il "grande" (quello che il momento chiede), gli altri seguono.
// Il pasto va in cima solo finché c'è e NON è già segnato; la sera "domani" c'è solo se si sa il primo impegno di domani.
const ORDINE = {
  mattina: ["impegno", "task", "studio", "corpo"],
  pranzo: ["pasto", "task", "impegno", "corpo"],
  pomeriggio: ["impegno", "task", "corpo", "studio"],
  cena: ["pasto", "task", "impegno", "corpo"],
  notte: ["chiusura", "task", "domani", "corpo"],
  tardi: ["impegno", "task", "studio", "corpo"],
};
// senzaChiusura (nuova struttura, 5 dic 2026: l'utente ha tolto "Chiudi la giornata" dalla Home): la sera il riquadro grande è
// "domani" se si sa il primo impegno, altrimenti il prossimo impegno/traguardo; i task restano nello slot largo.
export function ordineRiquadri(fase, { pasto = null, domani = null, senzaChiusura = false } = {}) {
  if (senzaChiusura && fase === "notte") return domani ? ["domani", "task", "corpo", "studio"] : ["impegno", "task", "corpo", "studio"];
  let ordine = [...(ORDINE[fase] || ORDINE.mattina)];
  if (fase === "pranzo" || fase === "cena") {
    if (!pasto) ordine = ["impegno", "task", "corpo", "studio"];
    else if (pasto.fatto) ordine = ["impegno", "task", "pasto", "corpo"];   // il pasto già segnato scende nello slot piccolo
  }
  if (fase === "notte" && !domani) ordine = ["chiusura", "task", "corpo", "studio"];
  return ordine;
}

const taskN = (n) => (n === 1 ? "1 task" : `${n} task`);

// La frase grande per momento. base = la frase del giorno (fraseDelGiorno). Dati: pasto (da pastoDellaFase), daFare (task aperti
// oggi), prossimoImpegno ("18:30" o null), acqua ({ valore, obiettivo } o null), chiusura (da chiusuraDelGiorno), domaniPrimo ("09:00").
export function fraseDellaFase(fase, { base = "", pasto = null, daFare = 0, prossimoImpegno = null, acqua = null, chiusura = null, domaniPrimo = null, domenica = false, settimana = null } = {}) {
  if (fase === "mattina") return base ? `Buongiorno. ${base}` : "Buongiorno.";
  if (fase === "tardi") return base ? `È tardi. ${base}` : "È tardi.";
  if (fase === "pranzo" || fase === "cena") {
    const nome = fase === "pranzo" ? "pranzo" : "cena";
    if (pasto && !pasto.fatto) return `È ora di ${nome}.${daFare ? ` Dopo ti restano ${taskN(daFare)}.` : ""}`;
    if (pasto?.fatto) return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} ${fase === "cena" ? "registrata" : "registrato"}.${daFare ? ` Restano ${taskN(daFare)}.` : ""}${prossimoImpegno ? ` Il prossimo impegno è alle ${prossimoImpegno}.` : ""}`;
    return `È ora di ${nome}.${daFare ? ` Ti restano ${taskN(daFare)}.` : ""}`;
  }
  if (fase === "pomeriggio") {
    const parti = [daFare ? `Ti restano ${taskN(daFare)}.` : "Niente più da fare per oggi."];
    if (prossimoImpegno) parti.push(`Il prossimo impegno è alle ${prossimoImpegno}.`);
    if (acqua && acqua.valore < Math.ceil(acqua.obiettivo * 0.6)) parti.push(`Acqua: ${acqua.valore} su ${acqua.obiettivo}.`);
    return parti.join(" ");
  }
  // notte: la chiusura della giornata
  if (!chiusura) return "Chiudi la giornata.";
  const fatti = [];
  if (chiusura.taskFatti) fatti.push(chiusura.taskFatti === 1 ? "1 task chiuso" : `${chiusura.taskFatti} task chiusi`);
  if (chiusura.abitudiniTotali) fatti.push(`${chiusura.abitudiniFatte} abitudini su ${chiusura.abitudiniTotali}`);
  const oggi = fatti.length ? `Oggi: ${fatti.join(", ")}.` : "Giornata tranquilla.";
  // la domenica sera si chiude anche la settimana: i giorni (su 7) con almeno un'abitudine fatta, dal dato della striscia
  const sett = domenica && Number.isFinite(settimana) && settimana >= 1 ? ` La settimana si chiude con ${settimana} ${settimana === 1 ? "giorno" : "giorni"} su 7 di abitudini.` : "";
  return `${oggi}${sett}${domaniPrimo ? ` Domani il primo impegno è alle ${domaniPrimo}.` : ""}`;
}

// Il riepilogo della sera: cosa è stato fatto e cosa manca, solo numeri che la Home ha già.
export function chiusuraDelGiorno({ taskFatti = 0, daFare = 0, abitudiniFatte = 0, abitudiniTotali = 0, kcal = 0, obiettivoKcal = null, acqua = null } = {}) {
  const mancano = [];
  if (daFare) mancano.push(daFare === 1 ? "1 task aperto" : `${daFare} task aperti`);
  if (abitudiniTotali && abitudiniFatte < abitudiniTotali) {
    const n = abitudiniTotali - abitudiniFatte;
    mancano.push(`${n} ${n === 1 ? "abitudine" : "abitudini"}`);
  }
  if (acqua && acqua.valore < acqua.obiettivo) {
    const n = acqua.obiettivo - acqua.valore;
    mancano.push(`${n} ${n === 1 ? "bicchiere" : "bicchieri"} d'acqua`);
  }
  return { taskFatti, daFare, abitudiniFatte, abitudiniTotali, kcal, obiettivoKcal, mancano, tuttoFatto: mancano.length === 0 };
}
