import { test } from "node:test";
import assert from "node:assert/strict";
import {
  eRichiestaLetturaDiretta,
  eCatturaChiara,
  trovaSezioneJarvis,
  cercaInJarvis,
  analizzaAmbiguita,
  interpretaRispostaChiarimento,
} from "../lib/whatsappChiarimento.js";

test("richieste di lettura dirette vanno subito agli agenti (senza creare task)", () => {
  for (const frase of [
    "leggi le mail",
    "Leggimi le mail",
    "mostrami le spese",
    "dammi gli esami",
    "fammi vedere le notifiche",
    "controlla le mail",
    "riassumi le email di oggi",
    "ho mail importanti",
    "che esami ho",
  ]) {
    assert.equal(eRichiestaLetturaDiretta(frase), true, `atteso true per: ${frase}`);
  }
  for (const frase of ["mail", "ho speso 12 euro", "comprare latte", "chiamare Marco"]) {
    assert.equal(eRichiestaLetturaDiretta(frase), false, `atteso false per: ${frase}`);
  }
});

test("catture chiare non vengono mai interrotte dal chiarimento", () => {
  const dati = {
    tasks: [{ id: "1", title: "Chiamare Marco", persona: "Marco" }],
    profile: { university: { exams: [{ subject: "Analisi 1" }] } },
  };
  for (const frase of [
    "ho speso 15 euro pizza",
    "pizza 12€",
    "chiamare Marco domani alle 18",
    "domani alle 15 dentista",
    "comprare latte",
    "ricordami di mandare la mail a Marco",
    "devo studiare Analisi",
    "ho mangiato pasta al pesto",
    "paga affitto",
    "segna analisi del sangue lunedì mattina",
  ]) {
    assert.equal(eCatturaChiara(frase), true, `eCatturaChiara atteso true per: ${frase}`);
    assert.equal(analizzaAmbiguita(frase, dati), null, `analizzaAmbiguita atteso null per: ${frase}`);
  }
});

test("scrivere 'mail' (o 'le mail', 'spese', 'notifiche', 'esami') chiede chiarimento 1/2", () => {
  const res = analizzaAmbiguita("mail", {});
  assert.ok(res);
  assert.equal(res.sezione, "posta");
  assert.equal(res.opzioni.length, 2);
  assert.equal(res.opzioni[0].tipo, "agente");
  assert.equal(res.opzioni[0].agentId, "posta");
  assert.equal(res.opzioni[1].tipo, "cattura");
  assert.match(res.messaggio, /Cosa intendevi con «mail»/);
  assert.match(res.messaggio, /Leggerti le email recenti/);
  assert.match(res.messaggio, /Creare un task «mail»/);

  // Se c'è già un task aperto chiamato "mail", lo segnala esplicitamente!
  const conTask = analizzaAmbiguita("mail", { tasks: [{ id: "t1", title: "mail", completedAt: null }] });
  assert.match(conTask.messaggio, /Hai già un task «mail» aperto/);
  assert.match(conTask.messaggio, /Creare un altro task «mail»/);

  // Altre sezioni con o senza articolo
  assert.equal(trovaSezioneJarvis("le mail")?.id, "posta");
  assert.equal(trovaSezioneJarvis("le mie spese")?.id, "finanze");
  assert.equal(trovaSezioneJarvis("notifiche")?.id, "notifiche");
  assert.equal(trovaSezioneJarvis("esami")?.id, "universita");
  assert.equal(trovaSezioneJarvis("abitudini")?.id, "abitudini");
  assert.equal(trovaSezioneJarvis("calendario")?.id, "calendario");
  assert.equal(trovaSezioneJarvis("patrimonio")?.id, "finanze");

  // Notifiche usa azioneDiretta (zero AI)
  const notif = analizzaAmbiguita("notifiche", {});
  assert.equal(notif.opzioni[0].tipo, "azione");
  assert.equal(notif.opzioni[0].azione, "notifiche");
});

test("se il testo esiste già dentro Jarvis (esami, task, persone, calendario, viaggi, notifiche) propone chiarimento", () => {
  const dati = {
    tasks: [
      { id: "t1", title: "Chiamare Marco", persona: "Marco", progetto: "Casa", completedAt: null },
      { id: "t2", title: "Vecchio task", completedAt: "2026-12-01T10:00:00Z" },
    ],
    events: [{ title: "Lezione Analisi 1" }],
    profile: {
      university: { exams: [{ subject: "Analisi 1" }] },
      trips: [{ destination: "Milano", voli: [{ compagnia: "Wizz Air", numeroVolo: "W4 6803", da: "TRN", a: "FCO" }] }],
      habits: [{ name: "Lettura" }],
      reading: [{ title: "Atomic Habits", author: "James Clear" }],
      shoppingList: [{ name: "Avocado", bought: false, inactive: false }],
    },
    notifiche: [{ tipo: "posta", titolo: "Conferma Ryanair Roma" }],
  };

  const analisi = analizzaAmbiguita("Analisi", dati);
  assert.ok(analisi);
  assert.equal(analisi.sezione, null);
  assert.ok(analisi.riscontri.some((r) => r.dove === "Università"));
  assert.ok(analisi.riscontri.some((r) => r.dove === "Calendario"));
  assert.match(analisi.messaggio, /Ho trovato «Analisi» già dentro Jarvis/);
  assert.match(analisi.messaggio, /1️⃣ Vedere cosa hai in Jarvis su «Analisi»/);
  assert.match(analisi.messaggio, /2️⃣ Creare un task «Analisi»/);

  const marco = analizzaAmbiguita("Marco", dati);
  assert.ok(marco);
  assert.ok(marco.riscontri.some((r) => r.dove === "Task"));

  const wizz = analizzaAmbiguita("Wizz Air", dati);
  assert.ok(wizz);
  assert.ok(wizz.riscontri.some((r) => r.dove === "Viaggi"));

  const ryanair = analizzaAmbiguita("Ryanair", dati);
  assert.ok(ryanair);
  assert.ok(ryanair.riscontri.some((r) => r.dove === "Posta"));

  // Task già completati NON generano falsi riscontri
  assert.equal(cercaInJarvis("Vecchio", dati).length, 0);

  // Qualcosa che NON è in Jarvis e NON è una sezione → null (va dritto a cattura)
  assert.equal(analizzaAmbiguita("cavo usb", dati), null);
  assert.equal(analizzaAmbiguita("ok", dati), null);
});

test("interpretaRispostaChiarimento capisce 1, 2, parole naturali, annulla e cambio argomento", () => {
  const pendente = analizzaAmbiguita("mail", {});

  for (const r of ["1", "1️⃣", "uno", "la prima", "sì", "leggi", "leggimi le mail", "volevo vedere le mail"]) {
    const esito = interpretaRispostaChiarimento(r, pendente);
    assert.equal(esito.esito, "opzione", `atteso opzione per: ${r}`);
    assert.equal(esito.opzione.chiave, "1", `atteso scelta 1 per: ${r}`);
  }

  for (const r of ["2", "2️⃣", "due", "la seconda", "task", "crea task", "crea una altra task", "segna"]) {
    const esito = interpretaRispostaChiarimento(r, pendente);
    assert.equal(esito.esito, "opzione", `atteso opzione per: ${r}`);
    assert.equal(esito.opzione.chiave, "2", `atteso scelta 2 per: ${r}`);
  }

  for (const r of ["annulla", "no", "niente", "lascia stare"]) {
    assert.deepEqual(interpretaRispostaChiarimento(r, pendente), { esito: "annulla" });
  }

  // Messaggio del tutto diverso → "altro" (così non resta bloccato e processa il nuovo messaggio!)
  assert.deepEqual(interpretaRispostaChiarimento("ho speso 12 euro di pranzo", pendente), { esito: "altro" });
  assert.deepEqual(interpretaRispostaChiarimento("che lezioni ho domani?", pendente), { esito: "altro" });
});
