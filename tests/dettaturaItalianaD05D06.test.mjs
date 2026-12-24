// Mark XIV.2 (D05–D06): separazione dettatura/comando, annullamento sicuro e 10 frasi italiane sintetiche.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizzaDettaturaItaliana, elaboraDettatura } from "../lib/dettaturaItaliana.js";

test("D05: in modalità dettatura 'Invia questa nota' rimane testo, annulla non inserisce e cambio focus sospende", () => {
  const r1 = elaboraDettatura({ testo: "Invia questa nota", modalita: "dettatura" });
  assert.equal(r1.inserisci, true);
  assert.equal(r1.eseguiComando, false);
  assert.equal(r1.testo, "Invia questa nota");

  const rAnnulla = elaboraDettatura({ testo: "Testo da buttare", modalita: "dettatura", annullato: true });
  assert.equal(rAnnulla.inserisci, false);
  assert.equal(rAnnulla.eseguiComando, false);
  assert.equal(rAnnulla.testo, "");

  const rFocus = elaboraDettatura({ testo: "Appunti di Fisica due", modalita: "dettatura", focusCambiato: true });
  assert.equal(rFocus.inserisci, false);
  assert.equal(rFocus.sospeso, true);
  assert.equal(rFocus.anteprima, "Appunti di Fisica 2");

  const rCmd = elaboraDettatura({ testo: "Invia questa nota", modalita: "comando" });
  assert.equal(rCmd.eseguiComando, true);
  assert.equal(rCmd.inserisci, false);
});

test("D06: dieci frasi italiane sintetiche (punteggiatura, date, importi, accenti, corsi, sicurezza e correzione)", () => {
  // 1-2: Importi
  assert.equal(normalizzaDettaturaItaliana("Ho speso ventitré euro e cinquanta"), "Ho speso 23,50 €");
  assert.equal(normalizzaDettaturaItaliana("Biglietto dieci euro"), "Biglietto 10 €");

  // 3-4: Corsi universitari
  assert.equal(normalizzaDettaturaItaliana("Esame di Analisi due"), "Esame di Analisi 2");
  assert.equal(normalizzaDettaturaItaliana("Laboratorio di Fisica uno"), "Laboratorio di Fisica 1");

  // 5-6: Date parlate
  assert.equal(normalizzaDettaturaItaliana("L'appello è il tredici gennaio"), "L'appello è il 13 gennaio");
  assert.equal(normalizzaDettaturaItaliana("Consegna dal venti marzo"), "Consegna dal 20 marzo");

  // 7-8: Accenti e punteggiatura
  assert.equal(normalizzaDettaturaItaliana("Università: giovedì è già pronto!"), "Università: giovedì è già pronto!");
  assert.equal(normalizzaDettaturaItaliana("Perché non lunedì?"), "Perché non lunedì?");

  // 9: Frase sensibile "non inviare" in dettatura resta testo puro
  const r9 = elaboraDettatura({ testo: "non inviare", modalita: "dettatura" });
  assert.equal(r9.eseguiComando, false);
  assert.equal(r9.testo, "non inviare");

  // 10: Correzione in corsa
  assert.equal(normalizzaDettaturaItaliana("Appuntamento alle nove anzi alle dieci"), "Appuntamento alle dieci");
});
