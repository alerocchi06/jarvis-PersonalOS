// L'arredo della casa salvato nel profilo (university.casaArredo, lo stesso jsonb dell'Università:
// nessuna migrazione), così lo ritrovi su ogni dispositivo. Solo browser. Si legge e si scrive il
// profilo intero perché il PATCH sostituisce tutto `university`: si cambia solo la propria chiave.
import { sanitizeArredo } from "./casaArredo.js";

export async function leggiArredoRemoto() {
  const r = await fetch("/api/profile", { cache: "no-store" });
  if (!r.ok) return null;
  const d = await r.json();
  const lista = d?.profile?.university?.casaArredo;
  return Array.isArray(lista) ? sanitizeArredo(lista) : null;
}

export async function salvaArredoRemoto(lista) {
  const r = await fetch("/api/profile", { cache: "no-store" });
  if (!r.ok) throw new Error("lettura profilo fallita");
  const d = await r.json();
  const university = { ...(d?.profile?.university || {}), casaArredo: sanitizeArredo(lista) };
  const w = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ university }) });
  if (!w.ok) throw new Error("salvataggio fallito");
}
