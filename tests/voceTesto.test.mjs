import { test } from "node:test";
import assert from "node:assert/strict";
import { preparaTestoVoce, numeroInItaliano, estraiFrasiPronte, unisciFrasiCorte } from "../lib/voceTesto.js";

test("numeroInItaliano: elisioni, accenti, centinaia e migliaia", () => {
  assert.equal(numeroInItaliano(0), "zero");
  assert.equal(numeroInItaliano(1), "uno");
  assert.equal(numeroInItaliano(21), "ventuno");
  assert.equal(numeroInItaliano(23), "ventitré");
  assert.equal(numeroInItaliano(28), "ventotto");
  assert.equal(numeroInItaliano(180), "centottanta");
  assert.equal(numeroInItaliano(1350), "milletrecentocinquanta");
  assert.equal(numeroInItaliano(2200), "duemiladuecento");
  assert.equal(numeroInItaliano(10500), "diecimilacinquecento");
});

test("preparaTestoVoce: calorie, grammi, gr e macro (caso reale 'quante kcal mi restano oggi')", () => {
  assert.equal(
    preparaTestoVoce("Ti restano 1.350 kcal oggi: 85 g di proteine, 120 gr di carboidrati e 45 g di grassi."),
    "Ti restano milletrecentocinquanta calorie oggi: ottantacinque grammi di proteine, centoventi grammi di carboidrati e quarantacinque grammi di grassi.",
  );
  assert.equal(preparaTestoVoce("1 g di sale e 1 kcal"), "un grammo di sale e una caloria");
  assert.equal(preparaTestoVoce("Hai mangiato 1200/2200 kcal"), "Hai mangiato milleduecento su duemiladuecento calorie");
  assert.equal(preparaTestoVoce("Quante kcal mi restano?"), "Quante calorie mi restano?");
});

test("preparaTestoVoce: importi in euro in parole italiane (anche al mese/anno)", () => {
  assert.equal(preparaTestoVoce("Hai speso 15,99 € oggi"), "Hai speso quindici euro e novantanove oggi");
  assert.equal(preparaTestoVoce("Netflix costa 15,99 €/mese"), "Netflix costa quindici euro e novantanove al mese");
  assert.equal(preparaTestoVoce("Saldo: € 42,30"), "Saldo: quarantadue euro e trenta");
  assert.equal(preparaTestoVoce("Totale € 15,00"), "Totale quindici euro");
  assert.equal(preparaTestoVoce("Solo € 1,05 di caffè"), "Solo un euro e cinque centesimi di caffè");
  assert.equal(preparaTestoVoce("Resto € 2,01"), "Resto due euro e un centesimo");
  assert.equal(preparaTestoVoce("Patrimonio € 1.250,50"), "Patrimonio milleduecentocinquanta euro e cinquanta");
  assert.equal(preparaTestoVoce("Variazione -€ 12,50"), "Variazione meno dodici euro e cinquanta");
});

test("preparaTestoVoce: unità comuni, decimali col punto, sigle, emoji e parentesi", () => {
  assert.equal(preparaTestoVoce("Peso 82.4 kg e 6.8 ore di sonno"), "Peso ottantadue virgola quattro chili e sei virgola otto ore di sonno");
  assert.equal(preparaTestoVoce("Bevi 1,5 l e 250 ml"), "Bevi uno virgola cinque litri e duecentocinquanta millilitri");
  assert.equal(preparaTestoVoce("Corsa 5 km in 30 min a 10 km/h"), "Corsa cinque chilometri in trenta minuti a dieci chilometri orari");
  assert.equal(preparaTestoVoce("Tra 30 minuti, 10 secondi e 50 grammi"), "Tra trenta minuti, dieci secondi e cinquanta grammi");
  assert.equal(preparaTestoVoce("Dura 1h 30 o 2 h"), "Dura un'ora e trenta o due ore");
  assert.equal(preparaTestoVoce("Fuori ci sono 18°C, il 1° dicembre"), "Fuori ci sono diciotto gradi, il primo dicembre");
  assert.equal(preparaTestoVoce("🏎️ Gara F1 (72 bpm) · +12,5%"), "Gara Formula uno, settantadue battiti al minuto, più dodici virgola cinque percento");
  assert.equal(preparaTestoVoce("Valore 0,05"), "Valore zero virgola zero cinque");
});

test("preparaTestoVoce: orari, date, elenchi e inglese", () => {
  assert.equal(preparaTestoVoce("Alle 14:30 del 11/12/2026"), "Alle quattordici e trenta del undici dicembre duemilaventisei");
  assert.equal(preparaTestoVoce("Alle 09:05 e alle 18:00"), "Alle nove e cinque e alle diciotto");
  assert.equal(preparaTestoVoce("Data 2026-12-01"), "Data primo dicembre duemilaventisei");
  assert.equal(preparaTestoVoce("1, 2, 3 prova"), "uno, due, tre prova");
  assert.equal(preparaTestoVoce("Added 15.99 to list", "en"), "Added 15.99 to list");
});

test("preparaTestoVoce: casi limite (vuoto, null, undefined)", () => {
  assert.equal(preparaTestoVoce(""), "");
  assert.equal(preparaTestoVoce(null), "");
  assert.equal(preparaTestoVoce(undefined), "");
});

test("estraiFrasiPronte: estrae frasi complete in streaming senza spezzare numeri o abbreviazioni", () => {
  const r1 = estraiFrasiPronte("Oggi ti restano 1.350 kcal e 85 g di proteine. Stasera puoi ");
  assert.deepEqual(r1.frasi, ["Oggi ti restano 1.350 kcal e 85 g di proteine."]);
  assert.equal(r1.resto, "Stasera puoi ");

  const r2 = estraiFrasiPronte("Per es. pasta o riso, circa 120 g");
  assert.deepEqual(r2.frasi, []);
  assert.equal(r2.resto, "Per es. pasta o riso, circa 120 g");

  const r3 = estraiFrasiPronte("Prima frase lunga abbastanza.\nSeconda frase ");
  assert.deepEqual(r3.frasi, ["Prima frase lunga abbastanza."]);
  assert.equal(r3.resto, "Seconda frase ");
});

test("preparaTestoVoce: pulisce <think>, link lunghi, markdown, blocchi di codice e pause negli elenchi", () => {
  assert.equal(
    preparaTestoVoce("<think>ragionamento interno</think>Vedi [il calendario](https://esempio.it/cal) su https://esempio.it/lungo"),
    "Vedi il calendario su",
  );
  assert.match(preparaTestoVoce("Ecco il codice:\n```js\nconst x = 1;\n```\nFine."), /codice omesso/i);
  assert.equal(
    preparaTestoVoce("- Primo impegno\n- Secondo impegno"),
    "Primo impegno. Secondo impegno.",
  );
});

test("unisciFrasiCorte: fonde le micro-frasi per evitare pause robotiche", () => {
  assert.deepEqual(
    unisciFrasiCorte(["Certo!", "Ecco il riepilogo della tua giornata di oggi."]),
    ["Certo! Ecco il riepilogo della tua giornata di oggi."],
  );
  assert.deepEqual(
    unisciFrasiCorte(["Frase lunga abbastanza da stare sola.", "Ok."]),
    ["Frase lunga abbastanza da stare sola. Ok."],
  );
});
