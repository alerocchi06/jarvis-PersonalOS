// I bicchieri d'acqua (nov 2026): toccando "+1" più volte di fila i numeri andavano a scatti — ogni tocco leggeva un valore
// vecchio, le scritture partivano in disordine e la lettura che seguiva ogni scrittura faceva tornare indietro il contatore.
// Qui le scritture vanno in FILA (una parte quando la precedente è finita), il contatore sullo schermo lo guidano i tocchi
// (non le letture del server finché ce n'è una in corso) e la lettura di controllo parte UNA volta sola, alla fine.
import { notifyCapture, notifyWaterChange } from "@/lib/useAutoRefresh";

let inCorso = 0;
let catena = Promise.resolve();
let confermato = null;     // l'ultimo valore che il server ha accettato

export const acquaInScrittura = () => inCorso > 0;

// Manda il nuovo valore in coda. onErrore(valoreConfermato) se la scrittura non riesce (si torna all'ultimo valore buono).
export function scriviAcqua(valore, valorePrima, onErrore) {
  if (confermato === null) confermato = valorePrima;
  inCorso++;
  catena = catena
    .then(() => fetch("/api/habits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ habitId: "acqua", value: valore }) }))
    .then((r) => { if (!r.ok) throw new Error("no"); confermato = valore; })
    .catch(() => { if (onErrore) onErrore(confermato); notifyWaterChange(confermato); })
    .finally(() => { inCorso--; if (inCorso === 0) { confermato = null; notifyCapture(); } });
  return catena;
}
