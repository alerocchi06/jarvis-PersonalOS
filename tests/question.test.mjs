import { test } from "node:test";
import assert from "node:assert/strict";
import { isQuestion } from "../lib/question.js";

test("isQuestion: riconosce domande classiche, apostrofate e senza punto di domanda", () => {
  for (const frase of [
    "Quanto ho speso questo mese?",
    "chi mi ha scritto",
    "com'è il meteo domani",
    "qual è il prossimo esame",
    "quand'è il volo",
    "dov'è la lezione",
    "cos'è successo",
    "a che ora ho lezione domani",
    "che esami ho",
    "che tempo fa oggi",
    "c'è qualche mail urgente",
    "ci sono notifiche",
    "sono libero giovedì sera",
    "ho mail importanti",
    "ho impegni domani",
  ]) {
    assert.equal(isQuestion(frase), true, `atteso true per: ${frase}`);
  }
});

test("isQuestion: riconosce richieste dirette di lettura e consultazioni mirate di sezioni Jarvis", () => {
  for (const frase of [
    "leggi le mail",
    "leggimi le email",
    "mostrami le spese",
    "dammi gli esami",
    "fammi vedere le notifiche",
    "controlla le mail",
    "cerca Amazon nelle mail",
    "riassumi le email di oggi",
    "dimmi i task di oggi",
    "ultime mail",
    "mail importanti",
    "mail non lette",
    "mail di oggi",
    "mail da Amazon",
    "email di Ryanair",
    "spese del mese",
    "spese di oggi",
    "prossimi esami",
    "prossimi voli",
    "impegni di domani",
    "lezioni di oggi",
    "meteo domani",
    "calorie di oggi",
  ]) {
    assert.equal(isQuestion(frase), true, `atteso true per: ${frase}`);
  }
});

test("isQuestion: NON intercetta catture vere né parole singole ambigue", () => {
  for (const frase of [
    "ho speso 15 euro di pizza",
    "domani alle 15 dentista",
    "ricordami di chiamare Marco",
    "devo comprare il latte",
    "comprare pane e uova",
    "segna 12 euro di caffè",
    "Marco mi deve 20 euro",
    "cena da Gino venerdì",
    "ho mangiato pasta al pesto",
    "mail",
    "spese",
    "esami",
    "Analisi",
    "",
    "quando arrivo chiamo mamma",
    "Quando torno a casa compro il latte",
    "quando esco da lezione devo fare la spesa",
    "Quando finisco ricordami di scrivere a Marco",
  ]) {
    assert.equal(isQuestion(frase), false, `atteso false per: ${frase}`);
  }
  // Con punto di domanda o vere domande con "quando" restano domande
  for (const domanda of [
    "quando arrivo a Milano?",
    "quando gioca la Inter",
    "quando ho l'esame",
    "quando apre il check-in",
  ]) {
    assert.equal(isQuestion(domanda), true, `atteso true per: ${domanda}`);
  }
});
