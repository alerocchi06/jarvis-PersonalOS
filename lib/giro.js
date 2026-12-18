// Un "giro" è una richiesta che fa più letture insieme (app/api/insieme). Dentro un giro:
//  - la STESSA domanda di lettura (stesso indirizzo e stesse intestazioni che cambiano la risposta) va al database una volta
//    sola: chi la ripete riceve una copia della risposta. All'apertura della Home 5 domande su 15 erano doppioni esatti (il
//    profilo leggero 3 volte, il log di oggi 3 volte, lo storico delle abitudini 2 volte), fatte da rotte che non si conoscono;
//  - le domande si contano, per la misura in Server-Timing.
// Fuori da un giro non cambia niente; le scritture non si condividono mai. Usato da lib/storeParts/db.js, provato in
// tests/giro.test.mjs. Perché conta: Supabase impiega ~30 ms anche per una domanda banale (Fase 3, intervento 2).
import { AsyncLocalStorage } from "node:async_hooks";

const giro = new AsyncLocalStorage();
export const inUnGiro = (fn) => giro.run({ memo: new Map(), domande: 0 }, fn);
export const domandeDelGiro = () => giro.getStore()?.domande ?? null;

// `leggi(input, init)` fa davvero la richiesta. Restituisce una Response (una copia, se condivisa).
export async function nelGiro(input, init, leggi) {
  const g = giro.getStore();
  const method = (init?.method || (typeof input !== "string" && input?.method) || "GET").toUpperCase();
  if (!g) return leggi(input, init);
  if (method !== "GET") { g.domande += 1; return leggi(input, init); }
  const h = new Headers(init?.headers);
  const chiave = `${String(input?.url || input)}|${h.get("accept") || ""}|${h.get("prefer") || ""}|${h.get("range") || ""}`;
  let p = g.memo.get(chiave);
  if (!p) {
    g.domande += 1;
    p = leggi(input, init).then(
      (res) => {
        if (!res?.ok) g.memo.delete(chiave);
        return res;
      },
      (err) => {
        g.memo.delete(chiave);
        throw err;
      }
    );
    g.memo.set(chiave, p);
  }
  // ognuno riceve la sua copia della risposta (il corpo si può leggere una volta sola)
  return (await p).clone();
}
