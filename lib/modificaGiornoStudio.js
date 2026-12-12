// "Modificami la giornata X con questi argomenti": la chat PROPONE di riscrivere ciò che si studia in un giorno del piano di
// studio, e solo dopo il tocco su Conferma la modifica parte (app/api/jarvis/azione). Funzioni pure, provate in
// tests/modificaGiornoStudio.test.mjs.
//
// Vale solo per il calendario scritto a mano (`manuali`): quello automatico non ha giorni scritti, e metterne uno solo
// farebbe diventare vuoti tutti gli altri (pianoStudio considera "a mano" ogni piano con almeno un giorno scritto).
import { dateRange } from "./pianoStudio.js";

export const MAX_VOCI_GIORNO = 12;

const KEY = /^\d{4}-\d{2}-\d{2}$/;
const pulisci = (s, n) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");

// L'ultimo giorno in cui il piano a mano esiste: `a` o l'ultimo esame, se più in là (come in pianoStudio).
function fineDelPiano(plan, esami = {}) {
  return [plan.a, ...Object.values(esami || {}).filter((d) => KEY.test(d || ""))].reduce((x, y) => (y > x ? y : x));
}

// La materia scritta dall'agente: il nome esatto, oppure un'abbreviazione ("Fisica" per "Fisica 1") ma SOLO se ce n'è una sola che
// corrisponde — con "Fisica 1" e "Fisica 2" nel piano, "Fisica" resta un errore che elenca le materie (5 dic 2026, brainstorming).
function trovaMateria(nomi, scritta) {
  const n = String(scritta || "").toLowerCase();
  if (!n) return null;
  if (nomi.has(n)) return nomi.get(n);
  const norm = (x) => x.replace(/[^a-zà-ù0-9]/g, "");
  const candidate = [...nomi.entries()].filter(([k]) => norm(k).startsWith(norm(n)) || norm(n).startsWith(norm(k)));
  return candidate.length === 1 ? candidate[0][1] : null;
}

// args: { giorno: "AAAA-MM-GG", voci: [{ materia, testo, fascia? }] } → { giorno, voci } oppure { errore } (messaggio per la chat)
export function validaModificaGiorno(args, plan, esami = {}) {
  if (!plan?.da || !plan?.a || !Array.isArray(plan.materie) || !plan.materie.length) return { errore: "Non c'è ancora un piano di studio." };
  if (!plan.manuali || !Object.keys(plan.manuali).length) {
    return { errore: "Il piano di studio è calcolato in automatico: non ha giorni scritti a mano, quindi non posso cambiarne uno solo senza rovinare gli altri. Si può cambiare il piano da Università → Piano di studio." };
  }
  const giorno = typeof args?.giorno === "string" ? args.giorno.trim() : "";
  if (!KEY.test(giorno)) return { errore: "Serve il giorno nel formato AAAA-MM-GG." };
  const fine = fineDelPiano(plan, esami);
  if (!dateRange(plan.da, fine).includes(giorno)) return { errore: `Quel giorno è fuori dal piano (va dal ${plan.da} al ${fine}).` };
  if (!Array.isArray(args?.voci) || args.voci.length > MAX_VOCI_GIORNO) return { errore: `Servono da 0 a ${MAX_VOCI_GIORNO} voci (0 = svuotare la giornata).` };
  const nomi = new Map(plan.materie.map((m) => [String(m.nome).toLowerCase(), String(m.nome)]));
  const voci = [];
  for (const v of args.voci) {
    const materia = trovaMateria(nomi, pulisci(v?.materia, 80));
    const testo = pulisci(v?.testo, 120);
    if (!materia) return { errore: `Materia non nel piano: ${pulisci(v?.materia, 40) || "(vuota)"}. Le materie sono: ${[...nomi.values()].join(", ")}.` };
    if (!testo) return { errore: "Ogni voce ha bisogno dell'argomento (testo)." };
    const nota = pulisci(v?.nota, 120);
    voci.push({ materia, testo, ...(v?.fascia === "mattina" || v?.fascia === "pomeriggio" ? { fascia: v.fascia } : {}), ...(nota ? { nota } : {}) });
  }
  return { giorno, voci };
}

// Il testo del pulsante Conferma.
export function descriviModificaGiorno({ giorno, voci }) {
  if (!voci.length) return `Studio del ${giorno}: svuota la giornata`;
  return `Studio del ${giorno}:\n${voci.map((v, i) => `${i + 1}. ${v.materia}: ${v.testo}${v.fascia ? ` (${v.fascia})` : ""}`).join("\n")}`;
}

// Il piano con quel giorno riscritto; gli altri giorni (e i "fatti") restano com'erano. Tocca solo `manuali`.
export function applicaModificaGiorno(plan, { giorno, voci }) {
  const manuali = { ...(plan.manuali || {}) };
  // una voce che era stata messa qui a mano (trascinata, "fisso") e resta uguale, resta fissata: la chat non deve disfare quello
  // che l'utente ha deciso nel calendario
  const precedenti = new Map((manuali[giorno] || []).map((v) => [`${v.materia}|${v.testo}`, v]));
  voci = voci.map((v) => {
    const prev = precedenti.get(`${v.materia}|${v.testo}`);
    const extra = {};
    if (prev?.fisso) { extra.fisso = true; if (prev.postoSpostato) extra.postoSpostato = prev.postoSpostato; }
    if (!v.nota && prev?.nota) extra.nota = prev.nota;
    return Object.keys(extra).length ? { ...v, ...extra } : v;
  });
  if (voci.length) manuali[giorno] = voci;
  else delete manuali[giorno];
  // se l'ultima giornata scritta viene svuotata il piano tornerebbe "automatico" di colpo: meglio tenere almeno un giorno vuoto
  if (!Object.keys(manuali).length) manuali[giorno] = [];
  return { ...plan, manuali };
}
