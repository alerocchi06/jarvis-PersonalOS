import { NextResponse } from "next/server";
import { readAppointmentsLight } from "@/lib/store";
import { pushGoogleCalendarEvent } from "@/lib/googleCalendar";
import { riprovaSoloGoogle } from "@/lib/googleSyncStato";

export const dynamic = "force-dynamic";

// Mark XI.2: riprova SOLO il passaggio mancante verso Google Calendar per un appuntamento
// già salvato su Jarvis, usando sempre lo stesso id (nessun duplicato né su Jarvis né su Google).
export async function POST(_request, { params }) {
  const { id } = await params;
  const appId = typeof id === "string" ? id.trim() : "";
  if (!appId) return NextResponse.json({ error: "id appuntamento mancante" }, { status: 400 });

  const lista = await readAppointmentsLight().catch(() => []);
  const evento = (Array.isArray(lista) ? lista : []).find((a) => a && a.id === appId);
  if (!evento) return NextResponse.json({ error: "appuntamento non trovato" }, { status: 404 });

  const googleSync = await riprovaSoloGoogle({ evento, pushFn: pushGoogleCalendarEvent });
  return NextResponse.json({ id: evento.id, googleSync });
}
