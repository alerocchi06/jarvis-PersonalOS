// L'obiettivo di peso e la dieta che si corregge (nov 2026). Pura: niente rete, niente modello, niente orologio —
// la data di oggi arriva da fuori. Non è un parere medico: sono conti semplici sul ritmo che hai scelto.
//
//  - 26: la "retta ideale" dal peso di partenza a quello obiettivo (con una data, o con un ritmo prudente se non la dai)
//        e dove sei rispetto a quella retta oggi.
//  - 27: una volta a settimana, confronta il ritmo REALE del tuo peso con quello voluto e PROPONE di cambiare le calorie
//        del giorno (poco, mai sotto un minimo). Non cambia niente da sola: chi la usa conferma.

const GIORNO = 86400000;
export const KCAL_PER_KG = 7700;                  // regola comune: ~7700 kcal per kg di peso
export const RITMO_PREDEFINITO = { perdita: 0.5, aumento: 0.25 };   // kg a settimana, senza data
export const KCAL_MINIME = 1400;
const MAX_CAMBIO = 300;                          // al massimo ±300 kcal al giorno per volta
const PASSO = 50;
const SOGLIA_CAMBIO = 100;                       // sotto questo, "sei in linea": non si propone niente

export const giorniTra = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / GIORNO);
export const aggiungiGiorni = (data, n) => new Date(Date.parse(`${data}T12:00:00Z`) + n * GIORNO).toISOString().slice(0, 10);
const kg = (v, d = 1) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });

// goal: { target, startWeight, startDate, targetDate? } → { startDate, startWeight, target, giorni, endDate, kgSettimana } o null
export function rettaIdeale(goal) {
  if (!goal) return null;
  const target = Number(goal.target), start = Number(goal.startWeight);
  if (!Number.isFinite(target) || !Number.isFinite(start) || !goal.startDate || target <= 0 || start <= 0) return null;
  const delta = target - start;
  if (Math.abs(delta) < 0.1) return null;
  let giorni = goal.targetDate ? giorniTra(goal.startDate, goal.targetDate) : 0;
  if (!(giorni > 0)) {
    const ritmo = delta < 0 ? RITMO_PREDEFINITO.perdita : RITMO_PREDEFINITO.aumento;
    giorni = Math.max(1, Math.ceil((Math.abs(delta) / ritmo) * 7));
  }
  return { startDate: goal.startDate, startWeight: start, target, giorni, endDate: aggiungiGiorni(goal.startDate, giorni), kgSettimana: (delta / giorni) * 7 };
}

// Il peso che "dovresti" avere in una certa data seguendo la retta (fermo ai due estremi).
export function pesoIdeale(retta, data) {
  const t = Math.min(retta.giorni, Math.max(0, giorniTra(retta.startDate, data)));
  return retta.startWeight + ((retta.target - retta.startWeight) * t) / retta.giorni;
}

export function arrivato(retta, peso) {
  return retta.target < retta.startWeight ? peso <= retta.target : peso >= retta.target;
}

// Dove sei rispetto alla retta con l'ultima pesata: { scarto (kg, + = sopra la retta), lato, arrivato, testo }
export function statoPeso(retta, ultima) {
  if (!retta || !ultima || !Number.isFinite(ultima.weight)) return null;
  if (arrivato(retta, ultima.weight)) return { scarto: 0, lato: "arrivato", arrivato: true, testo: `Hai raggiunto l'obiettivo di ${kg(retta.target)} kg.` };
  const scarto = Math.round((ultima.weight - pesoIdeale(retta, ultima.date)) * 10) / 10;
  const perdita = retta.target < retta.startWeight;
  const avanti = perdita ? scarto < 0 : scarto > 0;           // in perdita, stare SOTTO la retta è andare avanti
  if (Math.abs(scarto) < 0.3) return { scarto, lato: "in linea", arrivato: false, testo: "Sei in linea con il percorso." };
  return { scarto, lato: avanti ? "avanti" : "indietro", arrivato: false, testo: `Sei ${kg(Math.abs(scarto))} kg ${avanti ? "avanti" : "indietro"} rispetto al percorso.` };
}

// Il ritmo reale (kg a settimana, + sale / − scende) con una retta ai minimi quadrati sulle ultime pesate.
// pesi: [{ date, weight }] qualsiasi ordine. Servono almeno 4 pesate sparse su almeno 6 giorni, altrimenti null.
export function andamentoPeso(pesi = [], oggi, finestra = 14) {
  const p = pesi.filter((x) => Number.isFinite(x.weight) && x.weight > 0 && giorniTra(x.date, oggi) >= 0 && giorniTra(x.date, oggi) < finestra);
  if (p.length < 4) return null;
  const primo = p.reduce((m, q) => (q.date < m ? q.date : m), p[0].date);
  const xs = p.map((r) => giorniTra(primo, r.date));
  if (Math.max(...xs) - Math.min(...xs) < 6) return null;
  const n = xs.length, mx = xs.reduce((s, v) => s + v, 0) / n, my = p.reduce((s, r) => s + r.weight, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (p[i].weight - my); den += (xs[i] - mx) ** 2; }
  if (den === 0) return null;
  return { kgSettimana: (num / den) * 7, pesate: n };
}

function verbo(reale) {
  return Math.abs(reale) < 0.05 ? "è fermo" : reale < 0 ? "cala" : "sale";
}

// La proposta settimanale. Ritorna sempre { stato, ... }:
//  nessun-obiettivo | arrivato | pochi-dati | in-linea | al-minimo | riduci | aumenta
export function propostaDieta({ pesi = [], goal, kcalAttuale, oggi } = {}) {
  const retta = rettaIdeale(goal);
  if (!retta) return { stato: "nessun-obiettivo" };
  const ultima = pesi.filter((x) => Number.isFinite(x.weight)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (ultima && arrivato(retta, ultima.weight)) return { stato: "arrivato" };
  const a = andamentoPeso(pesi, oggi);
  if (!a) return { stato: "pochi-dati", motivo: "Servono almeno 4 pesate sparse in due settimane per capire il ritmo." };
  const voluto = retta.kgSettimana;
  const reale = a.kgSettimana;
  const base = { kgSettimanaReale: Math.round(reale * 100) / 100, kgSettimanaVoluto: Math.round(voluto * 100) / 100, pesate: a.pesate };
  const avviso = Math.abs(voluto) > 1 ? "Il ritmo che hai scelto è molto alto: valuta una data più lontana." : null;

  // se il ritmo reale è più alto del voluto (es. voluto −0.5, reale −0.2 → +0.3) bisogna mangiare MENO, e viceversa
  const gap = reale - voluto;
  let cambio = -gap * (KCAL_PER_KG / 7);
  cambio = Math.max(-MAX_CAMBIO, Math.min(MAX_CAMBIO, cambio));
  cambio = Math.round(cambio / PASSO) * PASSO;
  if (Math.abs(cambio) < SOGLIA_CAMBIO) return { ...base, stato: "in-linea", avviso, motivo: `Il tuo peso ${verbo(reale)} (${kg(Math.abs(reale), 2)} kg a settimana) come previsto dal percorso.` };

  const attuale = Number(kcalAttuale);
  let nuovo = Number.isFinite(attuale) ? attuale + cambio : null;
  if (nuovo != null && nuovo < KCAL_MINIME) nuovo = KCAL_MINIME;
  if (nuovo != null && nuovo === attuale) return { ...base, stato: "al-minimo", avviso, motivo: `Per rispettare il ritmo servirebbe scendere ancora, ma ${KCAL_MINIME} kcal al giorno è il minimo che propongo.` };
  const motivo = `Il tuo peso ${verbo(reale)} di ${kg(Math.abs(reale), 2)} kg a settimana; per il percorso servirebbe ${voluto < 0 ? "calare" : "salire"} di ${kg(Math.abs(voluto), 2)}.`;
  return { ...base, stato: cambio < 0 ? "riduci" : "aumenta", cambio: nuovo != null ? nuovo - attuale : cambio, kcalNuovo: nuovo, avviso, motivo };
}
