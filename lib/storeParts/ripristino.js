// Cosa toccare quando si ripristina un backup. Senza dipendenze, per poterlo provare (tests/lettureSicure.test.mjs).

// Tabella → dove sta nel file di backup.
const NEL_FILE = {
  tasks: (b) => b.tasks,
  people: (b) => b.people,
  captures: (b) => b.captures,
  memory: (b) => b.memory,
  registry: (b) => b.registry,
  daily_logs: (b) => b.dailyLogs,
  goals: (b) => b.goals,
  debts: (b) => b.debts,
  debt_movements: (b) => b.debtMovements,
  expenses: (b) => b.expenses,
  finance_snapshots: (b) => b.finance?.snapshots,
  appointments: (b) => b.appointments,
  assignments: (b) => b.assignments,
};

// Le tabelle da svuotare: solo quelle che il file porta davvero. Un file qualsiasi (o vuoto) viene rifiutato PRIMA
// di cancellare qualcosa.
export function tabelleDaSostituire(backup) {
  if (!backup?.profile || typeof backup.profile !== "object" || Array.isArray(backup.profile) || !Array.isArray(backup.tasks)) {
    throw new Error("questo file non sembra un backup di Jarvis: non ho toccato niente");
  }
  return Object.keys(NEL_FILE).filter((tabella) => NEL_FILE[tabella](backup) != null);
}

// Convalida preventiva del backup (Mark XIV · C03): controlla tipi e righe essenziali PRIMA
// che restoreState cancelli una sola tabella, così un file danneggiato o parziale non lascia
// mai il database svuotato a metà.
export function validaBackupPerRipristino(backup) {
  const tabelle = tabelleDaSostituire(backup);
  const tabelleArray = ["tasks", "people", "captures", "memory", "registry", "debts", "debt_movements", "expenses", "finance_snapshots", "appointments", "assignments"];
  for (const t of tabelleArray) {
    const val = NEL_FILE[t](backup);
    if (val == null) continue;
    if (!Array.isArray(val)) {
      throw new Error(`backup danneggiato: la sezione ${t} deve essere un elenco`);
    }
    for (let i = 0; i < val.length; i++) {
      const row = val[i];
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        throw new Error(`backup danneggiato: voce non valida in ${t} (posizione ${i})`);
      }
      if (!row.id || typeof row.id !== "string") {
        throw new Error(`backup danneggiato: manca id in ${t} (posizione ${i})`);
      }
    }
  }
  if (backup.dailyLogs != null && (typeof backup.dailyLogs !== "object" || Array.isArray(backup.dailyLogs))) {
    throw new Error("backup danneggiato: dailyLogs deve essere un oggetto per data");
  }
  if (backup.goals != null) {
    if (typeof backup.goals !== "object" || Array.isArray(backup.goals)) {
      throw new Error("backup danneggiato: goals deve essere un oggetto { week, month }");
    }
    if (backup.goals.week != null && !Array.isArray(backup.goals.week)) {
      throw new Error("backup danneggiato: goals.week deve essere un elenco");
    }
    if (backup.goals.month != null && !Array.isArray(backup.goals.month)) {
      throw new Error("backup danneggiato: goals.month deve essere un elenco");
    }
  }
  for (const e of backup.expenses || []) {
    if (typeof e.amount !== "number" || !Number.isFinite(e.amount)) {
      throw new Error(`backup danneggiato: importo non valido nella spesa ${e.id}`);
    }
  }
  for (const d of backup.debts || []) {
    if (typeof d.saldo !== "number" || !Number.isFinite(d.saldo)) {
      throw new Error(`backup danneggiato: saldo non valido nel debito ${d.id}`);
    }
  }
  return tabelle;
}

// Campi del profilo arrivati dopo: si ripristinano solo se il file li ha (un backup vecchio non li azzera).
export function campiExtraProfilo(p) {
  const patch = {};
  if ("weightGoal" in p) patch.weight_goal = p.weightGoal || null;
  if ("expenseRules" in p) patch.expense_rules = p.expenseRules || [];
  if ("automationRules" in p) patch.automation_rules = p.automationRules || [];
  return patch;
}
