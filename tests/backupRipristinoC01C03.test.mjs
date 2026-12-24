// Mark XIV · C01–C03: prova isolata di backup, rotazione 8 copie, convalida preventiva e ripristino.
// Zero rete e zero database reale: due ambienti sintetici completamente separati in memoria.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tabelleDaSostituire, validaBackupPerRipristino, campiExtraProfilo } from "../lib/storeParts/ripristino.js";

function creaAmbienteOrigine() {
  return {
    envId: "sintetico-origine",
    profile: {
      name: "Utente Prova",
      city: "Milano",
      calorieGoal: 2100,
      weightGoal: 74.5,
      expenseRules: [{ match: "esselunga", category: "spesa" }],
      automationRules: [],
      university: {
        exams: [{ id: "ex-1", subject: "Fisica I", date: "2027-01-19", cfu: 6 }],
        assignments: [{ id: "as-1", subject: "Fisica I", title: "Relazione pendolo", due: "2027-01-10" }],
      },
    },
    tasks: [
      { id: "t-open", title: "Ripassare Fisica I — cinematica", note: "", fascia: "oggi", completedAt: null, createdAt: "2026-12-20T09:00:00Z" },
      { id: "t-done", title: "Consegna laboratorio àèìòù", note: "fatto", fascia: "oggi", completedAt: "2026-12-21T16:30:00Z", createdAt: "2026-12-19T08:00:00Z" },
    ],
    people: [{ id: "p-1", name: "Lucia Verdi", birthday: "1999-05-12", phone: "" }],
    debts: [{ id: "d-1", persona: "Lucia Verdi", saldo: 17.5, updatedAt: "2026-12-22T10:00:00Z" }],
    debtMovements: [
      { id: "dm-1", persona: "Lucia Verdi", delta: 25.0, saldoDopo: 25.0, testo: "Cena", via: "app", createdAt: "2026-12-20T20:00:00Z" },
      { id: "dm-2", persona: "Lucia Verdi", delta: -7.5, saldoDopo: 17.5, testo: "Caffè e pizza", via: "app", createdAt: "2026-12-22T10:00:00Z" },
    ],
    expenses: [{ id: "e-1", description: "Caffè università", amount: 1.35, createdAt: "2026-12-22T08:15:00Z", source: "app" }],
    appointments: [
      {
        id: "ap-1",
        title: "Notte bianca Università",
        start: "2026-12-23T23:00:00+01:00",
        end: "2026-12-24T01:30:00+01:00",
        source: "app",
        createdAt: "2026-12-20T10:00:00Z",
        documents: [{ name: "biglietto-finto.pdf", url: "https://example.invalid/doc" }],
      },
    ],
    assignments: [{ id: "inc-1", kind: "research", title: "Orari biblioteca Fisica I", status: "done", params: {}, result: { ok: true } }],
    dailyLogs: { "2026-12-22": { habits: { acqua: true }, meals: [], health: { weight: 75.2 }, medicines: {} } },
    goals: { week: [{ id: "g-1", text: "Finire Fisica I", done: false, progress: 50 }], month: [] },
    captures: [],
    memory: [{ id: "m-1", text: "Riferimento: Fisica I aula B", source: "app", createdAt: "2026-12-20T12:00:00Z" }],
    registry: [],
    finance: { snapshots: [] },
  };
}

function creaAmbienteDestinazione() {
  return {
    envId: "sintetico-destinazione",
    profile: { name: "Sentinella" },
    tasks: [{ id: "sentinella-task", title: "DATO SENTINELLA SACRIFICABILE", completedAt: null }],
    people: [],
    debts: [],
    debtMovements: [],
    expenses: [],
    appointments: [],
    assignments: [],
    dailyLogs: {},
    goals: { week: [], month: [] },
    captures: [],
    memory: [],
    registry: [],
    finance: { snapshots: [] },
  };
}

function simulaRipristinoIsolato(destinazione, backup, { confirm = false } = {}) {
  if (confirm !== true) throw new Error("serve confirm: true");
  const tabelle = validaBackupPerRipristino(backup);
  const copia = structuredClone(destinazione);
  copia.profile = { ...backup.profile, ...campiExtraProfilo(backup.profile) };
  for (const t of tabelle) {
    if (t === "daily_logs") copia.dailyLogs = structuredClone(backup.dailyLogs);
    else if (t === "debt_movements") copia.debtMovements = structuredClone(backup.debtMovements);
    else if (t === "finance_snapshots") copia.finance = { snapshots: structuredClone(backup.finance?.snapshots || []) };
    else copia[t] = structuredClone(backup[t]);
  }
  return copia;
}

test("C01–C03: ripristino isolato sostituisce la sentinella, preserva relazioni/decimali/accenti/mezzanotte e lascia intatta l'origine", () => {
  const origine = creaAmbienteOrigine();
  const originePrima = JSON.stringify(origine);
  const destinazione = creaAmbienteDestinazione();
  assert.notEqual(origine.envId, destinazione.envId);

  const backup = JSON.parse(JSON.stringify(origine));
  const ripristinato = simulaRipristinoIsolato(destinazione, backup, { confirm: true });

  // Dato sentinella sostituito
  assert.ok(!ripristinato.tasks.some((t) => t.id === "sentinella-task"));
  // Persona con 2 movimenti e saldo esatto (25.0 - 7.5 = 17.5)
  assert.equal(ripristinato.people[0].name, "Lucia Verdi");
  assert.equal(ripristinato.debtMovements.length, 2);
  const sommaMov = ripristinato.debtMovements.reduce((s, m) => s + m.delta, 0);
  assert.equal(sommaMov, ripristinato.debts[0].saldo);
  assert.equal(ripristinato.debts[0].saldo, 17.5);
  // Task aperto e completato, accenti, decimali, evento a cavallo di mezzanotte e allegato
  assert.equal(ripristinato.tasks.filter((t) => !t.completedAt).length, 1);
  assert.equal(ripristinato.tasks.filter((t) => t.completedAt).length, 1);
  assert.match(ripristinato.tasks[1].title, /àèìòù/);
  assert.equal(ripristinato.expenses[0].amount, 1.35);
  assert.equal(ripristinato.appointments[0].start, "2026-12-23T23:00:00+01:00");
  assert.equal(ripristinato.appointments[0].end, "2026-12-24T01:30:00+01:00");
  assert.equal(ripristinato.appointments[0].documents[0].name, "biglietto-finto.pdf");
  // Origine invariata
  assert.equal(JSON.stringify(origine), originePrima);
});

test("C03: rifiuta ripristino senza conferma o con backup danneggiato PRIMA di toccare la destinazione", () => {
  const dest = creaAmbienteDestinazione();
  const destPrima = JSON.stringify(dest);
  const valido = creaAmbienteOrigine();

  assert.throws(() => simulaRipristinoIsolato(dest, valido, { confirm: false }), /confirm/);
  assert.throws(() => simulaRipristinoIsolato(dest, {}, { confirm: true }), /non sembra un backup/);
  assert.throws(() => simulaRipristinoIsolato(dest, { profile: {}, tasks: [{ title: "senza id" }] }, { confirm: true }), /manca id/);
  assert.throws(() => simulaRipristinoIsolato(dest, { profile: {}, tasks: [], expenses: [{ id: "e1", amount: "rotto" }] }, { confirm: true }), /importo non valido/);
  assert.throws(() => simulaRipristinoIsolato(dest, { profile: {}, tasks: [], debts: [{ id: "d1", saldo: NaN }] }, { confirm: true }), /saldo non valido/);
  assert.throws(() => simulaRipristinoIsolato(dest, { profile: {}, tasks: [], dailyLogs: [] }, { confirm: true }), /dailyLogs/);

  // La destinazione resta completamente intatta con la sentinella
  assert.equal(JSON.stringify(dest), destPrima);
  assert.equal(dest.tasks[0].id, "sentinella-task");
});

test("C02: rotazione 9 copie settimanali conserva esattamente le ultime 8", () => {
  const BACKUP_DA_TENERE = 8;
  const copie = [];
  for (let i = 1; i <= 9; i++) {
    copie.push(`2026-11-0${i}.json`);
    copie.sort((a, b) => b.localeCompare(a));
    if (copie.length > BACKUP_DA_TENERE) copie.splice(BACKUP_DA_TENERE);
  }
  assert.equal(copie.length, 8);
  assert.equal(copie[0], "2026-11-09.json");
  assert.ok(!copie.includes("2026-11-01.json"), "la 9a copia più vecchia deve essere rimossa");
  assert.ok(tabelleDaSostituire(creaAmbienteOrigine()).includes("appointments"));
});
