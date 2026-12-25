import test from "node:test";
import assert from "node:assert/strict";
import {
  parseFotoWhatsApp,
  fraseCatturaPiatto,
  formattaRispostaFoto,
  testoVocaleFoto,
} from "../lib/fotoOcchiali.js";

test("parseFotoWhatsApp gestisce piatto, appunto, scena, scontrino e cattura", () => {
  const piatto = parseFotoWhatsApp({
    tipo: "piatto",
    descrizione: "Pasta al pomodoro con parmigiano",
    calorie: 520,
    proteine: 18,
    carboidrati: 78,
    grassi: 14,
  });
  assert.equal(piatto.tipo, "piatto");
  assert.equal(piatto.calorie, 520);
  assert.ok(fraseCatturaPiatto(piatto).includes("Pasta al pomodoro"));
  assert.ok(formattaRispostaFoto(piatto).includes("~520 kcal"));
  assert.ok(testoVocaleFoto(piatto).includes("520 calorie"));

  const appunto = parseFotoWhatsApp({
    tipo: "appunto",
    titolo: "Lavagna Fisica 1",
    testo: "Legge di Newton F = m * a, esercizi pagina 42.",
  });
  assert.equal(appunto.tipo, "appunto");
  assert.ok(formattaRispostaFoto(appunto).includes("Lavagna Fisica 1"));
  assert.ok(testoVocaleFoto(appunto).includes("Lavagna Fisica 1"));

  const scena = parseFotoWhatsApp({
    tipo: "scena",
    risposta: "È un cartello di divieto di sosta valido dalle 8 alle 20 nei giorni feriali.",
  });
  assert.equal(scena.tipo, "scena");
  assert.equal(testoVocaleFoto(scena), scena.risposta);

  const scontrino = parseFotoWhatsApp({ tipo: "scontrino", importo: 18.5, negozio: "Esselunga" });
  assert.equal(scontrino.tipo, "scontrino");
  assert.equal(scontrino.importo, 18.5);
  assert.ok(formattaRispostaFoto(scontrino).includes("18,50 €"));
  assert.ok(formattaRispostaFoto(scontrino).includes("Esselunga"));

  const cattura = parseFotoWhatsApp({ tipo: "cattura", frasi: ["Esame di Fisica il 15 gennaio alle 9"] });
  assert.equal(cattura.tipo, "cattura");
  assert.equal(cattura.frasi.length, 1);

  assert.equal(parseFotoWhatsApp({ tipo: "sconosciuto" }).tipo, "niente");
});
