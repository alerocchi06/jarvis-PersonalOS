// (8 dic 2026, deciso dall'utente) Niente più Honcho: ogni cattura, anche di soldi e salute, andava a quel servizio esterno e
// l'app non la rileggeva mai. Questa prova impedisce che il collegamento torni per sbaglio.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const radice = new URL("../", import.meta.url);
const file = (cartella) => readdirSync(new URL(cartella, radice), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => `${cartella}${f}`);

test("nessun pezzo dell'app parla con Honcho", () => {
  const colpevoli = [...file("app/"), ...file("lib/"), ...file("components/")].filter((f) => /@honcho-ai|lib\/honcho|rememberCapture/.test(readFileSync(new URL(f, radice), "utf8")));
  assert.deepEqual(colpevoli, []);
});

test("la libreria di Honcho non è più installata con l'app", () => {
  const pacchetto = JSON.parse(readFileSync(new URL("package.json", radice), "utf8"));
  assert.equal(pacchetto.dependencies?.["@honcho-ai/sdk"], undefined);
});
