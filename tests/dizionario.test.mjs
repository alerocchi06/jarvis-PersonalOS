import { test } from "node:test";
import assert from "node:assert/strict";
import { nuovaVoce, testoVoce, vociDalleNote, vociNellaFrase, bloccoDizionario, MAX_VOCI } from "../lib/dizionario.js";

test("una voce valida si pulisce; le parole di tempo e di Jarvis sono rifiutate (caso limite di Gemini)", () => {
  assert.deepEqual(nuovaVoce("  Gino ", " la pizzeria  sotto casa "), { parola: "Gino", significato: "la pizzeria sotto casa" });
  assert.match(nuovaVoce("Domani", "il bar").errore, /parola di tempo/);
  assert.match(nuovaVoce("pranzo", "x y").errore, /parola di tempo/);
  assert.match(nuovaVoce("Lunedì", "x y").errore, /parola di tempo/, "anche con l'accento");
  assert.ok(nuovaVoce("x", "qualcosa").errore);
  assert.ok(nuovaVoce("Gino", "").errore);
  assert.equal(testoVoce({ parola: "Ateneo", significato: "università" }), "Ateneo = università");
});

test("dalle note alle voci: doppioni (vince la più recente) e note senza '=' ignorate", () => {
  const voci = vociDalleNote([
    { id: "3", text: "Gino = pizzeria nuova" },
    { id: "2", text: "una nota qualsiasi" },
    { id: "1", text: "gino = pizzeria vecchia" },
    { id: "0", text: "la verde = linea 4 del tram" },
  ]);
  assert.deepEqual(voci.map((v) => `${v.parola}|${v.significato}`), ["Gino|pizzeria nuova", "la verde|linea 4 del tram"]);
});

test("il blocco per le istruzioni: vuoto senza voci, al massimo MAX_VOCI righe", () => {
  assert.equal(bloccoDizionario([]), "");
  const tante = Array.from({ length: MAX_VOCI + 10 }, (_, i) => ({ parola: `p${i}`, significato: "s" }));
  const blocco = bloccoDizionario(tante);
  assert.equal((blocco.match(/^- "/gm) || []).length, MAX_VOCI);
  assert.match(blocco, /non sono mai date/);
});

test("nelle istruzioni vanno solo le voci che compaiono nella frase (parola intera)", () => {
  const voci = [{ parola: "Gino", significato: "pizzeria" }, { parola: "la verde", significato: "linea 4" }, { parola: "Ateneo", significato: "università" }];
  assert.deepEqual(vociNellaFrase(voci, "Gino 15").map((v) => v.parola), ["Gino"]);
  assert.deepEqual(vociNellaFrase(voci, "preso LA VERDE per il Ateneo").map((v) => v.parola), ["la verde", "Ateneo"]);
  assert.deepEqual(vociNellaFrase(voci, "Ginostra e politica"), [], "non dentro altre parole");
  assert.deepEqual(vociNellaFrase(voci, "ricordati che Marco è allergico"), []);
});
