"use client";

import { inFila } from "@/lib/scrittureInFila";

// Un campo del profilo fatto a elenco o a tabella (ricette salvate, programma della palestra, ...) si salva sopra il valore APPENA
// RILETTO dal server, non sopra la copia della scheda: così una modifica fatta da un altro dispositivo non si perde. Stessa regola
// di lib/universitaSalva.js e lib/abitudiniSalva.js. `cambia` riceve il valore fresco del campo e restituisce quello nuovo.
// In fila per campo (lib/scrittureInFila.js): due tocchi veloci non rileggono lo stesso valore, e tutti ricevono quello finale.
export function salvaCampoProfilo(campo, cambia) {
  return inFila(`profilo:${campo}`, () => rileggiEScrivi(campo, cambia));
}

async function rileggiEScrivi(campo, cambia) {
  const r = await fetch("/api/profile", { cache: "no-store" });
  if (!r.ok) throw new Error(`rilettura di ${campo} fallita`);
  const fresco = (await r.json())?.profile?.[campo];
  const nuovo = cambia(fresco);
  const w = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [campo]: nuovo }) });
  if (!w.ok) throw new Error(`salvataggio di ${campo} fallito`);
  return nuovo;
}
