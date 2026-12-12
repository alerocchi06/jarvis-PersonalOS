import { createHash } from "node:crypto";

// Due scritture che devono riuscire insieme: se la seconda (`scrivi`) fallisce si annulla la prima (`ritira`),
// così il tentativo dopo riparte da capo. Usata da lib/bank.js.
// Un id (a forma di uuid) ricavato da una chiave: la stessa operazione rifatta scrive la stessa riga, non una seconda.
export function idStabile(chiave) {
  const h = createHash("sha256").update(String(chiave)).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function oRitira(scrivi, ritira) {
  try {
    return await scrivi();
  } catch (errore) {
    await Promise.resolve().then(ritira).catch((e) => console.error("ritiro fallito:", e?.message || e));
    throw errore;
  }
}
