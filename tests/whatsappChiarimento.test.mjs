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
    "che obiettivi ho",
    "ho biglietti",
    "che tempo fa",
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
    expenses: [{ description: "Netflix", amount: 12.99 }],
    memory: [{ text: "La targa della macchina è AB123CD" }],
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

test("tutte le sezioni di Jarvis chiedono chiarimento 1/2 (e 3 se c'è già un task aperto)", () => {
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

  // Se c'è già un task aperto chiamato "mail", propone anche 3️⃣ Segnare come fatto!
  const conTask = analizzaAmbiguita("mail", { tasks: [{ id: "t1", title: "mail", completedAt: null }] });
  assert.equal(conTask.opzioni.length, 3);
  assert.equal(conTask.opzioni[2].tipo, "completa_task");
  assert.equal(conTask.opzioni[2].taskId, "t1");
  assert.match(conTask.messaggio, /Hai già un task «mail» aperto/);
  assert.match(conTask.messaggio, /Creare un altro task «mail»/);
  assert.match(conTask.messaggio, /3️⃣ Segnare come fatto «mail»/);

  // Tutte le aree di Jarvis
  const attese = [
    ["le mail", "posta"],
    ["le mie spese", "finanze"],
    ["patrimonio", "finanze"],
    ["banca", "finanze"],
    ["notifiche", "notifiche"],
    ["esami", "universita"],
    ["abitudini", "abitudini"],
    ["calendario", "calendario"],
    ["obiettivi", "obiettivi"],
    ["incarichi", "incarichi"],
    ["memoria", "memoria"],
    ["ristoranti", "ristoranti"],
    ["review", "review"],
    ["meteo", "meteo"],
    ["ricette", "salute"],
    ["dieta", "salute"],
    ["biglietti", "viaggi"],
    ["lista della spesa", "lista_spesa"],
  ];
  for (const [input, id] of attese) {
    assert.equal(trovaSezioneJarvis(input)?.id, id, `attesa sezione ${id} per: ${input}`);
  }

  // Azioni dirette a costo zero (niente chiamata AI)
  assert.equal(analizzaAmbiguita("notifiche", {}).opzioni[0].azione, "notifiche");
  assert.equal(analizzaAmbiguita("review", {}).opzioni[0].azione, "review");
  assert.equal(analizzaAmbiguita("lista della spesa", {}).opzioni[0].azione, "lista_spesa");
});

test("cerca in OGNI area di Jarvis (spese, debiti, obiettivi, persone, memoria, incarichi, ristoranti, dieta, documenti Mac, link...)", () => {
  const dati = {
    tasks: [
      { id: "t1", title: "Chiamare Marco", persona: "Marco", progetto: "Casa", completedAt: null },
      { id: "t2", title: "Vecchio task", completedAt: "2026-12-01T10:00:00Z" },
    ],
    events: [{ title: "Lezione Analisi 1" }],
    expenses: [{ description: "Netflix", amount: 12.99 }],
    debts: [{ persona: "Luca", saldo: 25 }],
    goals: { week: [{ text: "Correre 15 km", done: false }], month: [{ text: "Risparmiare 300 euro", done: false }] },
    people: [{ name: "Giulia Rossi", birthday: "1999-05-10" }],
    memory: [{ text: "La targa della macchina è AB123CD" }, { text: "Password wifi casa: abcdef" }],
    assignments: [{ title: "Monitora volo Tokyo" }],
    restaurants: [{ name: "Da Michele" }],
    macDocs: [{ nome: "Contratto_affitto_2026.pdf" }],
    links: [{ title: "Portale Università" }],
    profile: {
      university: { exams: [{ subject: "Analisi 1" }] },
      trips: [{ destination: "Milano", voli: [{ compagnia: "Wizz Air", numeroVolo: "W4 6803", da: "TRN", a: "FCO" }] }],
      habits: [{ name: "Lettura" }],
      reading: [{ title: "Atomic Habits", author: "James Clear" }],
      shoppingList: [{ name: "Avocado", bought: false, inactive: false }],
      savedRecipes: [{ name: "Carbonara proteica" }],
      ticketWatchlist: [{ name: "Coldplay" }],
      dietPlan: { lunedi: { pranzo: "Riso basmati con salmone" } },
    },
    notifiche: [{ tipo: "posta", titolo: "Conferma Ryanair Roma", testo: "Volo confermato" }],
  };

  // Università + Calendario → agente generale (2 aree)
  const analisi = analizzaAmbiguita("Analisi", dati);
  assert.ok(analisi);
  assert.ok(analisi.riscontri.some((r) => r.dove === "Università"));
  assert.ok(analisi.riscontri.some((r) => r.dove === "Calendario"));
  assert.equal(analisi.opzioni[0].agentId, "generale");

  // Spese → agente finanze
  const netflix = analizzaAmbiguita("Netflix", dati);
  assert.ok(netflix.riscontri.some((r) => r.dove === "Spese"));
  assert.equal(netflix.opzioni[0].agentId, "finanze");

  // Debiti → agente finanze
  const luca = analizzaAmbiguita("Luca", dati);
  assert.ok(luca.riscontri.some((r) => r.dove === "Debiti"));
  assert.equal(luca.opzioni[0].agentId, "finanze");

  // Memoria (targa, wifi) → trovato in Memoria!
  const targa = analizzaAmbiguita("targa", dati);
  assert.ok(targa.riscontri.some((r) => r.dove === "Memoria"));
  const wifi = analizzaAmbiguita("wifi", dati);
  assert.ok(wifi.riscontri.some((r) => r.dove === "Memoria"));

  // Obiettivi, Persone, Incarichi, Ristoranti, Ricette, Biglietti, Dieta, Documenti Mac, Collegamenti
  assert.ok(analizzaAmbiguita("Correre", dati).riscontri.some((r) => r.dove === "Obiettivi"));
  assert.ok(analizzaAmbiguita("Giulia", dati).riscontri.some((r) => r.dove === "Persone"));
  assert.ok(analizzaAmbiguita("Tokyo", dati).riscontri.some((r) => r.dove === "Incarichi"));
  assert.ok(analizzaAmbiguita("Da Michele", dati).riscontri.some((r) => r.dove === "Ristoranti"));
  assert.ok(analizzaAmbiguita("Carbonara", dati).riscontri.some((r) => r.dove === "Ricette"));
  assert.ok(analizzaAmbiguita("Coldplay", dati).riscontri.some((r) => r.dove === "Biglietti"));
  assert.ok(analizzaAmbiguita("salmone", dati).riscontri.some((r) => r.dove === "Dieta"));
  assert.ok(analizzaAmbiguita("Contratto", dati).riscontri.some((r) => r.dove === "Documenti Mac"));
  assert.ok(analizzaAmbiguita("Università", dati).riscontri.some((r) => r.dove === "Collegamenti"));
  assert.ok(analizzaAmbiguita("Wizz Air", dati).riscontri.some((r) => r.dove === "Viaggi"));
  assert.ok(analizzaAmbiguita("Ryanair", dati).riscontri.some((r) => r.dove === "Posta"));

  // Task aperto trovato → aggiunge anche l'opzione 3 "Segnare come fatto"!
  const marco = analizzaAmbiguita("Marco", dati);
  assert.equal(marco.opzioni.length, 3);
  assert.equal(marco.opzioni[2].tipo, "completa_task");
  assert.equal(marco.opzioni[2].taskId, "t1");
  assert.match(marco.messaggio, /3️⃣ Segnare come fatto «Chiamare Marco»/);

  // Task completati NON generano falsi riscontri
  assert.equal(cercaInJarvis("Vecchio", dati).length, 0);
});

test("anteprime ricche nel chiarimento: data/ora calendario, data esame, fascia task e importo formattato", () => {
  const dati = {
    timeZone: "Europe/Rome",
    tasks: [{ id: "t9", title: "Chiamare Dentista", fascia: "oggi", completedAt: null }],
    events: [{ title: "Dentista", start: "2026-12-15T14:00:00Z" }],
    expenses: [{ description: "Dentista visita", amount: 85.5 }],
    profile: { university: { exams: [{ subject: "Fisica 1", date: "2027-01-20" }] } },
  };

  const dent = analizzaAmbiguita("Dentista", dati);
  assert.ok(dent);
  assert.match(dent.messaggio, /Task: Chiamare Dentista \[oggi\]/);
  assert.match(dent.messaggio, /Calendario: Dentista \(.*15:00\)/);
  assert.match(dent.messaggio, /Spese: Dentista visita \(85,5 €\)/);
  assert.match(dent.messaggio, /3️⃣ Segnare come fatto «Chiamare Dentista»/);

  const fis = analizzaAmbiguita("Fisica", dati);
  assert.match(fis.messaggio, /Università: Fisica 1 \(20 gen\)/);
});

test("anche una parola singola sconosciuta (es. 'amazon', 'passaporto') chiede chiarimento invece di creare un task alla cieca", () => {
  const amazon = analizzaAmbiguita("amazon", {});
  assert.ok(amazon);
  assert.equal(amazon.opzioni.length, 2);
  assert.match(amazon.messaggio, /Cosa volevi fare con «amazon»/);
  assert.match(amazon.messaggio, /Cercare «amazon» in Jarvis e nelle email/);
  assert.match(amazon.messaggio, /Creare un task «amazon»/);

  assert.ok(analizzaAmbiguita("il dentista", {}));
  assert.ok(analizzaAmbiguita("passaporto", {}));

  // Frasi di 2+ parole non presenti in Jarvis (es. "cavo usb") o saluti ("ok", "ciao") NON vengono bloccate
  assert.equal(analizzaAmbiguita("cavo usb", {}), null);
  assert.equal(analizzaAmbiguita("ok", {}), null);
  assert.equal(analizzaAmbiguita("ciao", {}), null);
});

test("interpretaRispostaChiarimento capisce 1, 2, 3 (segna come fatto), parole naturali, annulla e cambio argomento", () => {
  const pendente = analizzaAmbiguita("Marco", { tasks: [{ id: "t1", title: "Chiamare Marco", completedAt: null }] });
  assert.equal(pendente.opzioni.length, 3);

  for (const r of ["1", "1️⃣", "uno", "la prima", "sì", "leggi", "mostrami cosa c'è"]) {
    const esito = interpretaRispostaChiarimento(r, pendente);
    assert.equal(esito.esito, "opzione", `atteso opzione per: ${r}`);
    assert.equal(esito.opzione.chiave, "1", `atteso scelta 1 per: ${r}`);
  }

  for (const r of ["2", "2️⃣", "due", "la seconda", "task", "crea task", "crea una altra task", "segna"]) {
    const esito = interpretaRispostaChiarimento(r, pendente);
    assert.equal(esito.esito, "opzione", `atteso opzione per: ${r}`);
    assert.equal(esito.opzione.chiave, "2", `atteso scelta 2 per: ${r}`);
  }

  for (const r of ["3", "3️⃣", "tre", "la terza", "fatto", "completa", "spunta", "segnalo come fatto"]) {
    const esito = interpretaRispostaChiarimento(r, pendente);
    assert.equal(esito.esito, "opzione", `atteso opzione per: ${r}`);
    assert.equal(esito.opzione.chiave, "3", `atteso scelta 3 per: ${r}`);
    assert.equal(esito.opzione.tipo, "completa_task");
  }

  for (const r of ["annulla", "no", "niente", "lascia stare"]) {
    assert.deepEqual(interpretaRispostaChiarimento(r, pendente), { esito: "annulla" });
  }

  // Messaggio del tutto diverso → "altro" (non resta bloccato e processa il nuovo messaggio!)
  assert.deepEqual(interpretaRispostaChiarimento("ho speso 12 euro di pranzo", pendente), { esito: "altro" });
  assert.deepEqual(interpretaRispostaChiarimento("che lezioni ho domani?", pendente), { esito: "altro" });
});
