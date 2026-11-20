import { NextResponse } from "next/server";
import { readState, readAppointments, readPeople, readDebts, readAllDebtMovements, readAssignments } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

// Scaricabile a mano dalle Impostazioni — non un backup automatico
// programmato, solo un modo per portarsi via una copia di tutto quando si
// vuole, senza toccare i dati veri (di sola lettura qui). Va di pari
// passo con POST /api/backup/restore, che lo rilegge: un campo aggiunto
// qui senza il corrispondente in restoreState() (lib/store.js) sparisce
// silenziosamente al primo ripristino.
export async function GET() {
  try {

    const state = await readState({ full: true, recall: true });
    // readState() lascia fuori le foto dei biglietti (vedi lib/store.js), e
    // non include affatto persone/debiti (schede a parte, mai lette dal giro
    // read-modify-write del resto dello stato) — in un backup ci devono
    // stare tutti, altrimenti un ripristino cancellerebbe contatti e conti
    // aperti senza che l'utente se ne accorga.
    const [appointments, people, debts, debtMovements, assignments] = await Promise.all([
      readAppointments(),
      readPeople(),
      readDebts(),
      readAllDebtMovements(),
      readAssignments(),
    ]);
    const backup = { ...state, appointments, people, debts, debtMovements, assignments };
    return new NextResponse(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="jarvis-backup-${getTodayKey()}.json"`,
      },
    });

  } catch (error) {
    console.error("GET /api/backup fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
