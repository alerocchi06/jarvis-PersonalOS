import { readState, readAppointments, readPeople, readDebts, readAllDebtMovements, readAssignments } from "@/lib/store";

// La copia completa dei dati, la stessa per il backup scaricato a mano (/api/backup) e per quello automatico della
// domenica (/api/cron/backup). Va di pari passo con POST /api/backup/restore, che la rilegge: un campo aggiunto qui
// senza il corrispondente in restoreState() (lib/store.js) sparisce silenziosamente al primo ripristino.
export async function componiBackup() {
  const state = await readState({ full: true, recall: true });
  // readState() lascia fuori le foto dei biglietti (vedi lib/store.js), e non include affatto persone/debiti (schede a
  // parte, mai lette dal giro read-modify-write del resto dello stato): in un backup ci devono stare tutti, altrimenti
  // un ripristino cancellerebbe contatti e conti aperti senza che l'utente se ne accorga.
  const [appointments, people, debts, debtMovements, assignments] = await Promise.all([
    readAppointments(),
    readPeople(),
    readDebts(),
    readAllDebtMovements(),
    readAssignments(),
  ]);
  return { ...state, appointments, people, debts, debtMovements, assignments };
}
