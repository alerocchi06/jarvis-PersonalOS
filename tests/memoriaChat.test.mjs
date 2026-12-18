import test from "node:test";
import assert from "node:assert/strict";
import { comandoMemoria, preparaAutoMemoria, comandoRimuoviMemoria } from "../lib/memoriaChat.js";

test("Mark IX riconosce le richieste esplicite e lascia invariati i normali comandi", () => {
  assert.deepEqual(comandoMemoria("Ricordati che preferisco il blu"), { modo: "Preferenze", testo: "preferisco il blu" });
  assert.deepEqual(comandoMemoria("Salva in Obsidian: [[Corso]]"), { modo: "Ricordi", testo: "[[Corso]]" });
  assert.equal(comandoMemoria("Cosa ti ricordi di Roma?").modo, "cerca");
  assert.equal(comandoMemoria("Apri memoria").testo, "");
  assert.equal(comandoMemoria("Ricordami domani di studiare"), null);
  assert.equal(comandoMemoria("Compra pane"), null);
});

test("preparaAutoMemoria collega task ed eventi con id e separa preferenze da ricordi", () => {
  assert.deepEqual(
    preparaAutoMemoria({ destinazione: "task", recordId: "t-1", titolo: "Studiare Fisica" }, "Studiare Fisica capitolo 3"),
    { modo: "auto", sezione: "Task", id: "t-1", titolo: "Studiare Fisica", testo: "Studiare Fisica capitolo 3" }
  );
  assert.deepEqual(
    preparaAutoMemoria({ destinazione: "calendario", recordId: "e-9", titolo: "Lezione Analisi", dataOra: "2026-12-20T09:00:00Z" }, "Lezione Analisi"),
    { modo: "auto", sezione: "Eventi", id: "e-9", titolo: "Lezione Analisi", testo: "Lezione Analisi\nData e ora: 2026-12-20T09:00:00Z" }
  );
  assert.equal(
    preparaAutoMemoria({ destinazione: "memoria", recordId: "m-2", titolo: "Studio" }, "Preferisco studiare la mattina").sezione,
    "Preferenze"
  );
  assert.equal(
    preparaAutoMemoria({ destinazione: "memoria", recordId: "m-3", titolo: "Codice porta" }, "La biblioteca chiude alle 20").sezione,
    "Ricordi"
  );
});

test("preparaAutoMemoria rispetta lo scudo privacy (mai soldi, salute, email o senza id per task/eventi)", () => {
  assert.equal(preparaAutoMemoria({ destinazione: "finanze", recordId: "f-1", titolo: "Spesa 20 euro" }, "Spesa 20 euro"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "salute", recordId: "s-1", titolo: "Peso 78 kg" }, "Peso 78 kg"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "task", recordId: "t-2", titolo: "Pagare bolletta 80 euro" }, "Pagare bolletta 80 euro"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "calendario", recordId: "e-2", titolo: "Visita dal dentista" }, "Visita dal dentista"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "task", titolo: "Senza id" }, "Senza id"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "task", recordId: "t-3", queued: true, titolo: "Offline" }, "Offline"), null);
});

test("comandoRimuoviMemoria prepara la rimozione solo per task ed eventi con id", () => {
  assert.deepEqual(comandoRimuoviMemoria("task", "t-1"), { modo: "rimuovi", sezione: "Task", id: "t-1" });
  assert.deepEqual(comandoRimuoviMemoria("calendario", "e-9"), { modo: "rimuovi", sezione: "Eventi", id: "e-9" });
  assert.equal(comandoRimuoviMemoria("finanze", "f-1"), null);
  assert.equal(comandoRimuoviMemoria("task", ""), null);
});
