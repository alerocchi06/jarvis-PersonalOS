// L'arredo della casa salvato nel profilo (university.casaArredo, lo stesso jsonb dell'Università:
// nessuna migrazione), così lo ritrovi su ogni dispositivo. Solo browser. Si legge e si scrive il
// profilo intero perché il PATCH sostituisce tutto `university`: si cambia solo la propria chiave.
import { sanitizeArredo } from "./casaArredo.js";
import { unisciElenco } from "./unisciElenco.js";
import { inFila } from "./scrittureInFila.js";

export async function leggiArredoRemoto() {
  const r = await fetch("/api/profile", { cache: "no-store" });
  if (!r.ok) return null;
  const d = await r.json();
  const lista = d?.profile?.university?.casaArredo;
  return Array.isArray(lista) ? sanitizeArredo(lista) : null;
}

// `prima` è l'arredo come lo si era letto (o salvato) l'ultima volta, `dopo` com'è adesso sullo schermo: sul profilo appena riletto
// si applicano solo gli oggetti messi o tolti qui (unisciElenco), così un oggetto messo da un altro dispositivo non sparisce.
// Restituisce l'elenco salvato.
// In fila con gli altri salvataggi dell'Università (stesso campo del profilo): vedi lib/scrittureInFila.js.
export function salvaArredoRemoto(prima, dopo) {
  return inFila("profilo:university", () => scriviArredo(prima, dopo));
}

async function scriviArredo(prima, dopo) {
  const r = await fetch("/api/profile", { cache: "no-store" });
  if (!r.ok) throw new Error("lettura profilo fallita");
  const d = await r.json();
  const fresca = Array.isArray(d?.profile?.university?.casaArredo) ? d.profile.university.casaArredo : [];
  const casaArredo = sanitizeArredo(unisciElenco(prima || [], dopo || [], fresca));
  const university = { ...(d?.profile?.university || {}), casaArredo };
  const w = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ university }) });
  if (!w.ok) throw new Error("salvataggio fallito");
  return casaArredo;
}
