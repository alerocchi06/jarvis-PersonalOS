import { NextResponse } from "next/server";
import { createAssignment, readAssignments, updateAssignment } from "@/lib/store";
import { runResearch } from "@/lib/research";
import { composeEmailDraft } from "@/lib/mailer";
import { notifica } from "@/lib/notifica";

// GET: gli incarichi di tipo "research"/"action" (i "watch" restano nella
// scheda Impostazioni di prima, su profile.ticket_watchlist — due posti
// diversi per ora, unificarli è un passo successivo).
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const status = statusParam ? statusParam.split(",") : undefined;
    const items = await readAssignments({ status });
    return NextResponse.json({ assignments: items });
  } catch (error) {
    console.error("lettura incarichi fallita:", error);
    return NextResponse.json({ error: error.message || "lettura fallita" }, { status: 500 });
  }
}

// POST { kind: "research", title } oppure { kind: "action", title, to }:
// crea l'incarico e lo porta avanti subito quanto può da solo.
// - "research" (una ricerca una tantum): la esegue nella stessa
//   richiesta — l'utente aspetta la risposta, non ha senso fargliela
//   aspettare un giro di cron come i "watch". Manda anche su Telegram.
// - "action" (per ora solo email): prepara la bozza (oggetto + corpo,
//   con lo stesso composeEmailDraft che usa la barra di cattura) e resta
//   "waiting_approval" — non manda MAI nulla da sola. Serve un
//   destinatario vero (indirizzo email), non un nome: chi ha scritto
//   l'incarico deve sapere a chi va, Jarvis non lo indovina.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const kind = body?.kind;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const to = typeof body?.to === "string" ? body.to.trim() : "";
  if (!title || !["research", "action"].includes(kind)) {
    return NextResponse.json({ error: "servono kind (research|action) e title" }, { status: 400 });
  }
  if (kind === "action" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return NextResponse.json({ error: "serve un destinatario email valido" }, { status: 400 });
  }

  try {
    const assignment = await createAssignment({ kind, title, status: kind === "research" ? "active" : "waiting_approval", params: kind === "action" ? { to } : {} });

    if (kind === "research") {
      const result = await runResearch(title);
      if (!result) {
        const updated = await updateAssignment(assignment.id, { status: "failed", completedAt: new Date().toISOString() });
        return NextResponse.json({ assignment: updated });
      }
      const lines = [result.summary, ...result.options.map((o) => `• ${o}`)].filter(Boolean).join("\n");
      const updated = await updateAssignment(assignment.id, { status: "done", result: lines, completedAt: new Date().toISOString() });
      // Il riassunto intero sta nella pagina Notifiche; sul telefono arriva una riga e il tocco apre quella pagina.
      await notifica({ tipo: "incarico", titolo: title, testo: lines, breve: `Ricerca pronta: ${title}` }).catch(() => {});
      return NextResponse.json({ assignment: updated });
    }

    // kind === "action": compone la bozza, non manda nulla.
    const draft = await composeEmailDraft(title);
    if (!draft) {
      const updated = await updateAssignment(assignment.id, { status: "failed", completedAt: new Date().toISOString() });
      return NextResponse.json({ assignment: updated });
    }
    const updated = await updateAssignment(assignment.id, { params: { to, subject: draft.subject, body: draft.body } });
    await notifica({ tipo: "incarico", titolo: `Bozza pronta: ${draft.subject}`, testo: `A: ${to}\nOggetto: ${draft.subject}\n\n${draft.body}`, breve: `Bozza pronta da approvare: ${draft.subject}` }).catch(() => {});
    return NextResponse.json({ assignment: updated });
  } catch (error) {
    console.error("creazione incarico fallita:", error);
    return NextResponse.json({ error: error.message || "creazione fallita" }, { status: 500 });
  }
}
