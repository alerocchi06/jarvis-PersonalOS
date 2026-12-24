import { NextResponse, after } from "next/server";
import { pushGoogleCalendarEvent } from "@/lib/googleCalendar";
import { classificaEsitoGoogle } from "@/lib/googleSyncStato";
import { addAppointment, readAppointmentsLight } from "@/lib/store";
import { correggiOraLocale } from "@/lib/date";
import { trovaDoppio } from "@/lib/appuntamentoDoppio";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

// Crea un appuntamento direttamente su singola tabella (evita updateState su 10 tabelle).
export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    // un orario senza fuso ("2026-12-09T21:00:00", dalla foto di un invito) è italiano: il server di Vercel lo leggeva in UTC
    const corretto = typeof body?.start === "string" ? correggiOraLocale(body.start) : null;
    const start = corretto ? new Date(corretto) : null;
    const outdoor = body?.outdoor === true;

    if (!title || !start || Number.isNaN(start.getTime())) {
      return NextResponse.json({ error: "servono un titolo e una data valida" }, { status: 400 });
    }

    const appointment = {
      id: crypto.randomUUID(),
      title,
      start: start.toISOString(),
      end: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
      source: "manuale",
      createdAt: new Date().toISOString(),
      outdoor,
    };

    // (6 dic 2026) già c'è uno con lo stesso titolo e la stessa ora: non se ne crea un secondo (lib/appuntamentoDoppio.js)
    const esistenti = await readAppointmentsLight();
    const doppio = trovaDoppio(esistenti, title, appointment.start);
    if (doppio) return NextResponse.json({ appointment: doppio, appointments: esistenti, giaPresente: true });

    await addAppointment(appointment);
    const appointments = [...esistenti, appointment];

    // Mark XI.2: eseguiamo l'invio a Google con tetto 4s per restituire lo stato reale
    // ("Sincronizzato con Google", "Salvato su Jarvis", "Collegamento da ripristinare").
    const googleSync = await Promise.race([
      pushGoogleCalendarEvent({ id: appointment.id, title, start: appointment.start, end: appointment.end })
        .catch(() => classificaEsitoGoogle({ ok: false, motivo: "errore" })),
      new Promise((resolve) => setTimeout(() => resolve(classificaEsitoGoogle({ ok: false, motivo: "errore" })), 4000)),
    ]);

    after(async () => {
      await eseguiAutomazioni({ tipo: "appuntamento", testo: title }).catch(() => {});
    });

    return NextResponse.json({ appointment, appointments, googleSync });
  } catch (error) {
    console.error("POST /api/appointments fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
