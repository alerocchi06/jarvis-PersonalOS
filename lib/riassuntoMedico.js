// Il riassunto per il medico o il nutrizionista (5 dic 2026, brainstorming: idea di Gemini). Un testo pulito con gli ultimi giorni di
// sonno, peso, passi, allenamenti e pasti, da copiare e incollare dove vuoi tu (WhatsApp, una mail): niente invii automatici, niente AI.
// I dati non escono da Jarvis se non li copi tu. Pura: provata in tests/riassuntoMedico.test.mjs. Tasto in Corpo (CorpoRiassunto.js).
//
// righe: le righe di /api/health ({ date, sleepHours, weight, steps, workouts, watchWorkouts, mealsCount, calories, protein }).

const media = (xs) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null);
const uno = (x) => (x == null ? null : Math.round(x * 10) / 10);
// in italiano, con la virgola: "6,8 ore", "82,4 kg" (il testo va a un medico)
const it = (x) => (x == null ? "" : Number(x).toLocaleString("it-IT", { maximumFractionDigits: 1 }));
const dataIt = (key) => new Date(`${key}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "Europe/Rome" });

// Le sedute di un giorno: il registro della palestra ha una voce per ESERCIZIO (tutte insieme sono una seduta sola), il
// Watch una per allenamento. I "Pesi" del Watch nello stesso giorno della palestra sono la stessa seduta.
function sedute(x) {
  const registro = x.workouts || [];
  const altri = registro.filter((w) => !w?.exercise).map((w) => (typeof w === "string" ? w : w?.name || w?.type || "allenamento"));
  const palestra = registro.some((w) => w?.exercise);
  const watch = (x.watchWorkouts || []).map((w) => w?.tipo || "allenamento").filter((tipo) => !(palestra && tipo === "Pesi"));
  return [...(palestra ? ["Palestra"] : []), ...altri, ...watch];
}

export function riassuntoMedico(righe = [], { oggi, giorni = 14 } = {}) {
  const daKey = new Date(Date.parse(`${oggi}T12:00:00Z`) - (giorni - 1) * 86400000).toISOString().slice(0, 10);
  const r = righe.filter((x) => x?.date >= daKey && x.date <= oggi).sort((a, b) => a.date.localeCompare(b.date));
  const righeTesto = [`Riassunto degli ultimi ${giorni} giorni (dal ${dataIt(daKey)} al ${dataIt(oggi)}), dai dati che ho registrato.`, ""];

  const sonni = r.map((x) => x.sleepHours).filter((x) => Number.isFinite(x) && x > 0);
  if (sonni.length) {
    const corte = sonni.filter((x) => x < 6).length;
    if (sonni.length === 1) righeTesto.push(`Sonno: ${it(uno(sonni[0]))} ore (una sola notte registrata).`);
    else righeTesto.push(`Sonno: in media ${it(uno(media(sonni)))} ore a notte (da ${it(uno(Math.min(...sonni)))} a ${it(uno(Math.max(...sonni)))}), ${sonni.length} notti registrate${corte ? `, ${corte} sotto le 6 ore` : ""}.`);
  } else righeTesto.push("Sonno: nessun dato registrato.");

  const pesi = r.filter((x) => Number.isFinite(x.weight) && x.weight > 0);
  if (pesi.length >= 2) {
    const d = uno(pesi.at(-1).weight - pesi[0].weight);
    righeTesto.push(`Peso: da ${it(pesi[0].weight)} kg (${dataIt(pesi[0].date)}) a ${it(pesi.at(-1).weight)} kg (${dataIt(pesi.at(-1).date)}), ${d === 0 ? "stabile" : `${d > 0 ? "+" : ""}${it(d)} kg`}.`);
  } else if (pesi.length === 1) righeTesto.push(`Peso: ${it(pesi[0].weight)} kg (${dataIt(pesi[0].date)}).`);
  else righeTesto.push("Peso: nessun dato registrato.");

  const passi = r.map((x) => x.steps).filter((x) => Number.isFinite(x) && x > 0);
  if (passi.length) righeTesto.push(`Passi: in media ${Math.round(media(passi)).toLocaleString("it-IT")} al giorno (${passi.length === 1 ? "un giorno" : `${passi.length} giorni`} con il dato).`);

  const allenamenti = r.flatMap(sedute);
  if (allenamenti.length) {
    const conta = {};
    for (const a of allenamenti) conta[a] = (conta[a] || 0) + 1;
    righeTesto.push(`Allenamenti: ${allenamenti.length} (${Object.entries(conta).map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(", ")}).`);
  } else righeTesto.push("Allenamenti: nessuno registrato.");

  const conPasti = r.filter((x) => x.mealsCount > 0);
  if (conPasti.length) {
    const kcal = media(conPasti.map((x) => x.calories || 0));
    const prot = media(conPasti.map((x) => x.protein || 0));
    const quanti = conPasti.length === 1 ? "un giorno" : `${conPasti.length} giorni`;
    // senza calorie stimate non si scrivono numeri falsi ("in media 0 kcal")
    righeTesto.push(kcal > 0 ? `Alimentazione: ${quanti} con i pasti registrati, in media ${Math.round(kcal)} kcal e ${Math.round(prot)} g di proteine al giorno (stime).` : `Alimentazione: ${quanti} con i pasti registrati, senza calorie stimate.`);
  } else righeTesto.push("Alimentazione: nessun pasto registrato.");

  righeTesto.push("", "Le medicine non sono incluse in questo riassunto.");
  return righeTesto.join("\n");
}
