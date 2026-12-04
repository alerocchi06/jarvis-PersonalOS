import { test } from "node:test";
import assert from "node:assert/strict";
import { inFila, scrittureInCorso, dopoLeScritture } from "../lib/scrittureInFila.js";

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// Un "server" finto: rileggere e riscrivere un elenco, con un po' di attesa in mezzo (come la rete).
function serverFinto() {
  let fatti = [];
  return {
    get fatti() { return fatti; },
    async spunta(voce) {
      const letti = [...fatti];
      await pausa(20);
      fatti = [...letti, voce];
      return fatti;
    },
  };
}

test("due spunte veloci senza fila: la seconda cancella la prima (il difetto)", async () => {
  const s = serverFinto();
  await Promise.all([s.spunta("A"), s.spunta("B")]);
  assert.equal(s.fatti.length, 1);
});

test("due spunte veloci in fila: restano tutte e due, e tutti ricevono il valore finale", async () => {
  const s = serverFinto();
  const [a, b] = await Promise.all([inFila("prova", () => s.spunta("A")), inFila("prova", () => s.spunta("B"))]);
  assert.deepEqual(s.fatti, ["A", "B"]);
  assert.deepEqual(a, ["A", "B"]);   // anche il primo tocco riceve la copia finale: lo schermo non torna indietro
  assert.deepEqual(b, ["A", "B"]);
});

test("se un lavoro fallisce, l'errore arriva a lui e gli altri ricevono l'ultimo valore buono", async () => {
  const s = serverFinto();
  const a = inFila("prova2", () => s.spunta("A"));
  const b = inFila("prova2", async () => { throw new Error("rete"); });
  await assert.rejects(b, /rete/);
  assert.deepEqual(await a, ["A"]);
});

test("la rilettura delle schede aspetta la fine della fila", async () => {
  const s = serverFinto();
  let riletto = false;
  const p = inFila("prova3", () => s.spunta("A"));
  assert.equal(scrittureInCorso(), true);
  dopoLeScritture(() => { riletto = true; });
  assert.equal(riletto, false);
  await p;
  assert.equal(riletto, true);
  assert.equal(scrittureInCorso(), false);
});

// Aggiornamento istantaneo (dic 2026): una scrittura riuscita dopo un tocco fa rileggere le schede; una partita da sola no.
test("dopo un salvataggio voluto dall'utente le schede si rileggono; senza tocco, una lettura, un errore: no", async () => {
  const ascoltatori = {};
  const chiamate = [];
  globalThis.window = {
    location: { href: "http://localhost/", origin: "http://localhost" },
    addEventListener: (ev, f) => { ascoltatori[ev] = f; },
    fetch: async (url, init) => { chiamate.push(url); return { ok: !String(url).includes("rotta-rotta") }; },
  };
  let riletture = 0;
  const { installaScrittureInFila } = await import("../lib/scrittureInFila.js?istantaneo");
  installaScrittureInFila({ dopoScrittura: () => { riletture++; } });

  await window.fetch("/api/tasks", { method: "POST" });            // nessun tocco prima: partita da sola
  await pausa(5);
  assert.equal(riletture, 0);

  ascoltatori.pointerdown();                                         // ora l'utente tocca
  await window.fetch("/api/tasks", { method: "POST" });
  await pausa(5);
  assert.equal(riletture, 1);

  await window.fetch("/api/tasks");                                  // una lettura non conta
  await window.fetch("/api/rotta-rotta", { method: "POST" });        // un salvataggio fallito nemmeno
  await window.fetch("/api/capture", { method: "POST" });            // la cattura ha già il suo avviso
  await pausa(5);
  assert.equal(riletture, 1);
  delete globalThis.window;
});
