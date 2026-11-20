import { NextResponse, after } from "next/server";
import { readAppointmentsLight, updateState } from "@/lib/store";
import { deleteAppleCalendarEvent } from "@/lib/appleCalendar";

// Rimuove un appuntamento aggiunto per errore (via cattura o dalla
// dashboard). Se aveva un gemello su Apple Calendar (vedi
// lib/appleCalendar.js) sparisce anche da lì, altrimenti resterebbe
// un evento fantasma che Jarvis non conosce più.
export async function DELETE(request, { params }) {
  try {

    const { id } = await params;
    const appointments = await readAppointmentsLight();
    const target = appointments.find((a) => a.id === id);

    await updateState((s) => ({
      ...s,
      appointments: (s.appointments || []).filter((a) => a.id !== id),
    }));

    if (target?.appleEventUrl) {
      after(() => deleteAppleCalendarEvent(target.appleEventUrl));
    }
    return NextResponse.json({ ok: true });

  } catch (error) {
    console.error("DELETE /api/appointments/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
