// Scrive un appuntamento di Jarvis sul tuo Google Calendar (calendario principale). Funziona solo se hai collegato Google
// con il permesso del calendario (Impostazioni → Notifiche e promemoria → Avvisi biglietti → ricollega Gmail: la
// schermata di Google chiede anche il calendario). Senza quel permesso non succede niente, in silenzio: mai un errore che
// risale fino alla cattura o al salvataggio che l'ha generato. Come per Apple Calendar (lib/appleCalendar.js), l'evento
// parte quando l'appuntamento viene creato; modifiche e cancellazioni fatte dopo NON si propagano.
import { fetchT } from "@/lib/fetchTimeout";
import { getAccessToken } from "@/lib/gmail";
import { readTicketAlertsConfig } from "@/lib/store";

// La parte pura: il corpo della richiesta a Google per un evento. start/end sono stringhe ISO (o Date).
export function corpoEvento({ title, start, end }) {
  const inizio = new Date(start);
  const fine = end ? new Date(end) : new Date(inizio.getTime() + 60 * 60 * 1000);
  return {
    summary: String(title || "").trim().slice(0, 200) || "Appuntamento",
    start: { dateTime: inizio.toISOString() },
    end: { dateTime: (fine > inizio ? fine : new Date(inizio.getTime() + 60 * 60 * 1000)).toISOString() },
    description: "Creato da Jarvis",
  };
}

// Ritorna { ok: true, id } oppure { ok: false, motivo } con motivo "non-collegato" | "permesso" | "errore".
export async function pushGoogleCalendarEvent({ title, start, end }) {
  try {
    if (!title || !start || Number.isNaN(new Date(start).getTime())) return { ok: false, motivo: "errore" };
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato" };
    const accessToken = await getAccessToken(refreshToken);
    const res = await fetchT("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(corpoEvento({ title, start, end })),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, motivo: "permesso" };
    if (!res.ok) return { ok: false, motivo: "errore" };
    const dati = await res.json().catch(() => ({}));
    return { ok: true, id: dati.id || null };
  } catch (error) {
    console.error("Google Calendar: scrittura saltata:", error.message);
    return { ok: false, motivo: "errore" };
  }
}
