import { NextResponse } from "next/server";
import { readAssignments, updateAssignment } from "@/lib/store";
import { sendEmail } from "@/lib/mailer";

// Il solo posto dove un incarico "action" diventa davvero irreversibile —
// mai chiamato da solo, sempre da un tocco esplicito dell'utente su
// "Manda" in Impostazioni. Stessa email che l'utente ha già visto scritta
// per intero prima di premere: nessuna sorpresa tra quello che ha letto e
// quello che parte.
export async function POST(request, { params }) {
  const { id } = await params;
  try {
    // Niente readAssignment(id) dedicata — la lista è corta (pochi
    // incarichi alla volta), non vale una funzione a parte solo per
    // questo controllo.
    const [assignment] = await readAssignments({ status: "waiting_approval" }).then((list) => list.filter((a) => a.id === id));
    if (!assignment || assignment.kind !== "action") {
      return NextResponse.json({ error: "incarico non trovato o non in attesa di conferma" }, { status: 404 });
    }
    const { to, subject, body } = assignment.params || {};
    if (!to || !subject || !body) {
      return NextResponse.json({ error: "bozza incompleta" }, { status: 400 });
    }
    await sendEmail({ to, subject, body });
    const updated = await updateAssignment(id, { status: "done", completedAt: new Date().toISOString() });
    return NextResponse.json({ assignment: updated });
  } catch (error) {
    console.error("invio incarico fallito:", error);
    return NextResponse.json({ error: error.message || "invio fallito" }, { status: 500 });
  }
}
