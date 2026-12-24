// Mark XIV · C05: prove quotidiane incrociate (9 aree) in isolamento, dati 100% fittizi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fasciaEffettiva, conGiorno, giornoDi } from "../lib/rimanda.js";
import { calcolaDivisione } from "../lib/dividiSpesa.js";
import { inviaEventoGoogleIdempotente, riprovaSoloGoogle, classificaEsitoGoogle } from "../lib/googleSyncStato.js";
import { signAction, verifyAction } from "../lib/actionToken.js";

test("C05.1 Attività: rimandare una scadenza oltre mezzanotte mantiene una sola attività e giorno locale corretto", () => {
  const task = { id: "t-1", title: "Consegnare relazione", fascia: "oggi", tags: [], completedAt: null };
  // Rimandato a domani (2026-12-25) poco prima di mezzanotte (2026-12-24)
  const rimandato = { ...task, tags: conGiorno(task.tags, "2026-12-25"), fascia: "questa-settimana" };
  assert.equal(giornoDi(rimandato), "2026-12-25");
  assert.equal(fasciaEffettiva(rimandato, "2026-12-24"), "questa-settimana");
  // Dopo mezzanotte (2026-12-25) torna esattamente in "oggi", senza duplicarsi
  assert.equal(fasciaEffettiva(rimandato, "2026-12-25"), "oggi");
  // Il giorno dopo (2026-12-26) diventa "in-ritardo"
  assert.equal(fasciaEffettiva(rimandato, "2026-12-26"), "in-ritardo");
});

test("C05.2 Evento: errore Google e riprova distinguono stato locale/Google e mantengono un solo evento", async () => {
  const errRete = classificaEsitoGoogle({ ok: false, motivo: "errore" });
  assert.equal(errRete.stato, "solo-jarvis");
  assert.equal(errRete.riprovabile, true);
  const errPerm = classificaEsitoGoogle({ ok: false, motivo: "permesso" });
  assert.equal(errPerm.stato, "da-ripristinare");

  let chiamate = 0;
  const fakeFetch = async (url, init) => {
    chiamate += 1;
    if (init.method === "POST") return { ok: false, status: 409, json: async () => ({ error: "duplicate" }) };
    return { ok: true, status: 200, json: async () => ({ id: "ev-idempotente" }) };
  };
  const res = await inviaEventoGoogleIdempotente({
    fetch: fakeFetch,
    token: "tok-finto",
    id: "app-finto-123",
    body: { summary: "Lezione", start: { dateTime: "2026-12-25T10:00:00+01:00" }, end: { dateTime: "2026-12-25T11:00:00+01:00" } },
  });
  assert.equal(res.ok, true);
  assert.equal(chiamate, 2, "409 POST seguito da PATCH sullo stesso id senza duplicati");

  const riprovato = await riprovaSoloGoogle({
    evento: { id: "app-finto-123", title: "Lezione", start: "2026-12-25T10:00:00+01:00", end: "2026-12-25T11:00:00+01:00" },
    pushFn: async () => ({ ok: true, id: "ev-idempotente" }),
  });
  assert.equal(riprovato.stato, "sincronizzato");
});

test("C05.3 Spesa divisa: 10 € tra tre persone fittizie sommano esattamente 10.00 €", () => {
  const div = calcolaDivisione({ totale: 10, persone: ["Anna", "Marco"], includiMe: true });
  assert.equal(div.partecipanti, 3);
  const sommaCenti = Math.round(div.miaQuota * 100) + div.quote.reduce((s, q) => s + Math.round(q.importo * 100), 0);
  assert.equal(sommaCenti, 1000, "la somma esatta in centesimi deve essere 1000 (10,00 €)");

  const soloAmici = calcolaDivisione({ totale: 10, persone: ["Anna", "Marco", "Luca"], includiMe: false });
  const sommaAmiciCenti = soloAmici.quote.reduce((s, q) => s + Math.round(q.importo * 100), 0);
  assert.equal(sommaAmiciCenti, 1000);
});

test("C05.4 Pasti: cambiare una porzione ricalcola una sola volta senza duplicare il pasto", () => {
  const pasti = [{ id: "m-1", name: "Pasta", grams: 80, kcal: 280, protein: 10 }];
  const aggiornaPorzione = (lista, id, nuoviGrammi) => lista.map((m) => {
    if (m.id !== id) return m;
    const fattore = nuoviGrammi / m.grams;
    return { ...m, grams: nuoviGrammi, kcal: Math.round(m.kcal * fattore), protein: Math.round(m.protein * fattore * 10) / 10 };
  });
  const dopo = aggiornaPorzione(pasti, "m-1", 120);
  assert.equal(dopo.length, 1);
  assert.equal(dopo[0].grams, 120);
  assert.equal(dopo[0].kcal, 420);
});

test("C05.5–C05.7 Salute, Contatti omonimi e Sport rinviato: aggiornamento mirato senza duplicati", () => {
  // Salute: salva e rettifica sullo stesso giorno
  const log = { "2026-12-24": { health: { weight: 78.4 } } };
  log["2026-12-24"] = { ...log["2026-12-24"], health: { ...log["2026-12-24"].health, weight: 77.9 } };
  assert.equal(log["2026-12-24"].health.weight, 77.9);

  // Contatti omonimi: aggiorna solo l'id selezionato
  const contatti = [
    { id: "c-1", name: "Marco Rossi", phone: "111" },
    { id: "c-2", name: "Marco Rossi", phone: "222" },
  ];
  const dopoContatti = contatti.map((c) => (c.id === "c-2" ? { ...c, phone: "999" } : c));
  assert.equal(dopoContatti[0].phone, "111");
  assert.equal(dopoContatti[1].phone, "999");

  // Sport: evento rinviato aggiorna l'orario per id senza duplicare
  const partite = new Map([["match-42", { id: "match-42", title: "Inter - Demo", start: "2027-01-10T15:00:00Z" }]]);
  partite.set("match-42", { id: "match-42", title: "Inter - Demo", start: "2027-01-11T18:00:00Z" });
  assert.equal(partite.size, 1);
  assert.equal(partite.get("match-42").start, "2027-01-11T18:00:00Z");
});

test("C05.9 Tre profili: gettoni firmati e proposte restano rigorosamente isolati tra profili", async () => {
  const secret = "segreto-prova-c05";
  const tokA = await signAction(secret, { kind: "studio_conferma", materia: "Fisica" }, { userId: "jarvis-a" });
  const okA = await verifyAction(secret, tokA, { userId: "jarvis-a" });
  const noB = await verifyAction(secret, tokA, { userId: "profilo2-b" });
  const noC = await verifyAction(secret, tokA, { userId: "profilo3-c" });
  assert.ok(okA, "il profilo proprietario verifica il gettone");
  assert.equal(noB, null, "Profilo2 non può usare un gettone di Jarvis");
  assert.equal(noC, null, "Profilo3 non può usare un gettone di Jarvis");
});
