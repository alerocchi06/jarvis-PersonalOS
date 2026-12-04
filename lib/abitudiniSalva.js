"use client";

import { inFila } from "@/lib/scrittureInFila";

// Le abitudini (l'elenco: nomi, obiettivi, bottiglia, ...) si salvano sopra l'elenco APPENA RILETTO dal server, non sopra la copia
// che la scheda ha in mano (può avere minuti): così un'abitudine aggiunta o cambiata da un altro dispositivo non si perde. Stessa
// regola di Università (lib/universitaSalva.js). `cambia` riceve l'elenco fresco e restituisce quello nuovo.
// In fila (lib/scrittureInFila.js): due tocchi veloci non rileggono lo stesso elenco, e tutti ricevono quello finale.
export function salvaAbitudini(cambia) {
  return inFila("profilo:habits", () => rileggiEScrivi(cambia));
}

async function rileggiEScrivi(cambia) {
  const r = await fetch("/api/profile?light=1", { cache: "no-store" });
  const fresche = r.ok ? (await r.json())?.profile?.habits : null;
  if (!Array.isArray(fresche)) throw new Error("rilettura delle abitudini fallita");
  const nuove = cambia(fresche);
  const w = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ habits: nuove }) });
  if (!w.ok) throw new Error("salvataggio delle abitudini fallito");
  return (await w.json().catch(() => null))?.profile?.habits || nuove;
}
