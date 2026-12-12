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
  if (!backup?.profile || typeof backup.profile !== "object" || !Array.isArray(backup.tasks)) {
    throw new Error("questo file non sembra un backup di Jarvis: non ho toccato niente");
  }
  return Object.keys(NEL_FILE).filter((tabella) => NEL_FILE[tabella](backup) != null);
}

// Campi del profilo arrivati dopo: si ripristinano solo se il file li ha (un backup vecchio non li azzera).
export function campiExtraProfilo(p) {
  const patch = {};
  if ("weightGoal" in p) patch.weight_goal = p.weightGoal || null;
  if ("expenseRules" in p) patch.expense_rules = p.expenseRules || [];
  if ("automationRules" in p) patch.automation_rules = p.automationRules || [];
  return patch;
}
