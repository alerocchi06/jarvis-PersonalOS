// La frase grande in cima alla schermata Agenti, scritta da codice (nessuna AI): il totale degli ultimi 30 giorni —
// risposte, costo, l'agente più usato, quelle andate male. Le schede mostrano i numeri di ogni agente, non questi totali. Pura.
const usd = (v) => (v > 0 ? `$${v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "nulla");

export function fraseAgenti(agenti = []) {
  const risposte = agenti.reduce((s, a) => s + (a.domande || 0), 0);
  if (!risposte) return "Gli agenti non hanno ancora risposto a niente.";
  const costo = agenti.reduce((s, a) => s + (a.costoUsd || 0), 0);
  const fallite = agenti.reduce((s, a) => s + (a.fallite || 0), 0);
  const top = agenti.slice().sort((a, b) => (b.domande || 0) - (a.domande || 0))[0];
  const parti = [`In 30 giorni hanno risposto ${risposte} ${risposte === 1 ? "volta" : "volte"}, costo ${usd(costo)}.`];
  if (top && agenti.length > 1) parti.push(`Il più usato è ${top.nome}.`);
  if (fallite > 0) parti.push(fallite === 1 ? "1 risposta non è riuscita." : `${fallite} risposte non sono riuscite.`);
  return parti.join(" ");
}
