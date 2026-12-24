import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MODELLI_TASTO_ARANCIONE,
  preparaRichiestaArancione,
} from "../lib/tastoArancione.js";

test("preparaRichiestaArancione costruisce richieste sicure con modello e bot", () => {
  const res = preparaRichiestaArancione({
    bot: "Einstein",
    modelloId: "idea-jarvis",
    testo: "Aggiungi una vista settimanale compatta per gli esami",
  });
  assert.equal(res.ok, true);
  assert.equal(res.bot, "Einstein");
  assert.match(res.testo, /senza modificare segreti/i);
  assert.match(res.testo, /vista settimanale compatta/i);
});

test("preparaRichiestaArancione blocca richieste vuote, troppo lunghe o con dati sensibili", () => {
  assert.equal(preparaRichiestaArancione({ testo: "   " }).ok, false);
  assert.equal(preparaRichiestaArancione({ testo: "a".repeat(1200) }).ok, false);

  const privato = preparaRichiestaArancione({ testo: "Controlla il mio IBAN e il conto corrente" });
  assert.equal(privato.ok, false);
  assert.match(privato.error, /privacy/i);
});

test("preparaRichiestaArancione ripiega sul bot predefinito se il bot non è valido", () => {
  const res = preparaRichiestaArancione({ bot: "Sconosciuto", modelloId: "doc-mac", testo: "Riassumi appunti fisica" });
  assert.equal(res.ok, true);
  assert.equal(res.bot, "Archimede");
  assert.equal(MODELLI_TASTO_ARANCIONE.length, 3);
});
