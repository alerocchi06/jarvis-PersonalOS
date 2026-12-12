import { test } from "node:test";
import assert from "node:assert/strict";
import { validaRegola, validaElenco, corrisponde, riempi, azioniDa, MAX_REGOLE, MAX_AZIONI_PER_EVENTO } from "../lib/automazioni.js";

const base = { id: "r1", nome: "Spesa grossa", quando: "spesa", se: { tipo: "importo_sopra", valore: "100" }, allora: { azione: "crea_task", testo: "Controllare il budget dopo {testo} ({importo})" }, attiva: true };

test("una regola valida si ripulisce (numeri veri, testi tagliati)", () => {
  const v = validaRegola(base);
  assert.equal(v.ok, true);
  assert.equal(v.regola.se.valore, 100);
  assert.equal(v.regola.attiva, true);
});

test("regole non valide: nome, evento, condizione fuori posto, valore, azione, testo", () => {
  assert.equal(validaRegola({ ...base, nome: " " }).ok, false);
  assert.equal(validaRegola({ ...base, quando: "boh" }).ok, false);
  assert.equal(validaRegola({ ...base, se: { tipo: "valore_sopra", valore: 5 } }).ok, false);          // non vale per le spese
  assert.equal(validaRegola({ ...base, se: { tipo: "importo_sopra", valore: "tanto" } }).ok, false);
  assert.equal(validaRegola({ ...base, se: { tipo: "importo_sopra", valore: "" } }).ok, false);
  assert.equal(validaRegola({ ...base, allora: { azione: "manda_sms", testo: "x" } }).ok, false);
  assert.equal(validaRegola({ ...base, allora: { azione: "nota", testo: "  " } }).ok, false);
  assert.equal(validaRegola(null).ok, false);
});

test("l'elenco: id unici e massimo 20 regole", () => {
  assert.equal(validaElenco([base, { ...base, id: "r2" }]).ok, true);
  assert.equal(validaElenco([base, base]).ok, false);
  assert.equal(validaElenco(Array.from({ length: MAX_REGOLE + 1 }, (_, i) => ({ ...base, id: `x${i}` }))).ok, false);
  assert.equal(validaElenco("no").ok, false);
});

test("quando scatta: importo, categoria, testo, progetto, valore e regole spente", () => {
  const r = validaRegola(base).regola;
  assert.equal(corrisponde(r, { tipo: "spesa", importo: 150 }), true);
  assert.equal(corrisponde(r, { tipo: "spesa", importo: 100 }), false);
  assert.equal(corrisponde(r, { tipo: "task_chiuso", importo: 150 }), false);
  assert.equal(corrisponde({ ...r, attiva: false }, { tipo: "spesa", importo: 150 }), false);
  const cat = validaRegola({ ...base, se: { tipo: "categoria", valore: "fuori casa" } }).regola;
  assert.equal(corrisponde(cat, { tipo: "spesa", categoria: "🍽 Fuori casa" }), true);
  assert.equal(corrisponde(cat, { tipo: "spesa", categoria: "🛒 Spesa" }), false);
  const peso = validaRegola({ id: "p", nome: "Peso alto", quando: "peso", se: { tipo: "valore_sopra", valore: 90 }, allora: { azione: "nota", testo: "Peso {valore}" } }).regola;
  assert.equal(corrisponde(peso, { tipo: "peso", valore: 91.5 }), true);
  assert.equal(corrisponde(peso, { tipo: "peso", valore: 80 }), false);
  const sonno = validaRegola({ id: "s", nome: "Poco sonno", quando: "sonno", se: { tipo: "valore_sotto", valore: 6 }, allora: { azione: "crea_task", testo: "Andare a letto presto" } }).regola;
  assert.equal(corrisponde(sonno, { tipo: "sonno", valore: 5.2 }), true);
  const testo = validaRegola({ id: "t", nome: "Tesi", quando: "task_chiuso", se: { tipo: "testo_contiene", valore: "capitolo" }, allora: { azione: "nota", testo: "Finito: {testo}" } }).regola;
  assert.equal(corrisponde(testo, { tipo: "task_chiuso", testo: "Scrivere il Capitolo 2" }), true);
});

test("i segnaposto si riempiono e le azioni sono al massimo 5", () => {
  assert.equal(riempi("Controllare dopo {testo} ({importo})", { testo: "tv", importo: 150 }), "Controllare dopo tv (€ 150)");
  const regole = Array.from({ length: 8 }, (_, i) => ({ ...validaRegola({ ...base, id: `r${i}` }).regola }));
  const azioni = azioniDa(regole, { tipo: "spesa", importo: 500, testo: "tv" });
  assert.equal(azioni.length, MAX_AZIONI_PER_EVENTO);
  assert.equal(azioni[0].testo, "Controllare il budget dopo tv (€ 500)");
  assert.deepEqual(azioniDa(regole, { tipo: "spesa", importo: 5 }), []);
});

test("nuovi eventi (email, appuntamento, programma) e nuove azioni (WhatsApp, bot Mac, calendario)", () => {
  const mail = validaRegola({
    id: "m1",
    nome: "Mail segreteria",
    quando: "email_ricevuta",
    se: { tipo: "mittente_contiene", valore: "segreteria" },
    allora: { azione: "avvisa_whatsapp", testo: "Mail da {mittente}: {testo}" },
  });
  assert.equal(mail.ok, true);
  assert.equal(corrisponde(mail.regola, { tipo: "email_ricevuta", mittente: "segreteria@universita.it", testo: "Appello" }), true);
  assert.equal(corrisponde(mail.regola, { tipo: "email_ricevuta", mittente: "amazon.it", testo: "Pacco" }), false);
  assert.equal(azioniDa([mail.regola], { tipo: "email_ricevuta", mittente: "Segreteria", testo: "Esame" })[0].testo, "Mail da Segreteria: Esame");

  const dom = validaRegola({
    id: "p1",
    nome: "Piano settimana",
    quando: "programma",
    se: { tipo: "fascia", valore: "domenica_sera" },
    allora: { azione: "chiedi_bot_mac", bot: "clover", testo: "Preparami la settimana" },
  });
  assert.equal(dom.ok, true);
  assert.equal(dom.regola.allora.bot, "Clover");
  assert.equal(corrisponde(dom.regola, { tipo: "programma", fascia: "domenica_sera" }), true);
  assert.equal(corrisponde(dom.regola, { tipo: "programma", fascia: "mattina" }), false);

  const bloccataSpesa = validaRegola({
    id: "priv1",
    nome: "Spesa a bot",
    quando: "spesa",
    se: { tipo: "qualsiasi" },
    allora: { azione: "chiedi_bot_mac", bot: "Clover", testo: "Controlla la spesa" },
  });
  assert.equal(bloccataSpesa.ok, false);
  const bloccataTesto = validaRegola({
    id: "priv2",
    nome: "Salute a bot",
    quando: "programma",
    se: { tipo: "fascia", valore: "sera" },
    allora: { azione: "chiedi_bot_mac", bot: "Clover", testo: "Controlla il mio peso e il mio saldo" },
  });
  assert.equal(bloccataTesto.ok, false);
  assert.equal(validaRegola({ ...dom.regola, se: { tipo: "fascia", valore: "mai" } }).ok, false);

  const cal = validaRegola({
    id: "c1",
    nome: "Promemoria",
    quando: "appuntamento",
    se: { tipo: "testo_contiene", valore: "treno" },
    allora: { azione: "crea_evento", testo: "Check-in {testo}" },
  });
  assert.equal(cal.ok, true);
  assert.equal(corrisponde(cal.regola, { tipo: "appuntamento", testo: "Treno per Roma" }), true);
});
