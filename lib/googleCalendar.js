// Scrive un appuntamento di Jarvis sul tuo Google Calendar (calendario principale). Funziona solo se hai collegato Google
// con il permesso del calendario (Impostazioni → Notifiche e promemoria → Avvisi biglietti → ricollega Gmail: la
// schermata di Google chiede anche il calendario). Senza quel permesso non succede niente, in silenzio: mai un errore che
// risale fino alla cattura o al salvataggio che l'ha generato. Come per Apple Calendar (lib/appleCalendar.js), l'evento
// parte quando l'appuntamento viene creato e sparisce quando si cancella; le modifiche fatte dopo NON si propagano.
import { idEvento, togliEvento, aggiornaEvento, cercaEventiGoogle, aggiornaEventoGoogleDiretto, togliEventoGoogleDiretto } from "@/lib/googleEvento";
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
export async function pushGoogleCalendarEvent({ id, title, start, end }) {
  try {
    if (!title || !start || Number.isNaN(new Date(start).getTime())) return { ok: false, motivo: "errore" };
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato" };
    const accessToken = await getAccessToken(refreshToken);
    const res = await fetchT("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      // l'id scelto da noi serve a ritrovare l'evento quando l'impegno si cancella (lib/googleEvento.js)
      body: JSON.stringify({ ...corpoEvento({ title, start, end }), ...(idEvento(id) ? { id: idEvento(id) } : {}) }),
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

// L'impegno cancellato in Jarvis sparisce anche da Google. Stessa regola della scrittura: mai un errore che risale.
export async function deleteGoogleCalendarEvent({ id, title, start }) {
  try {
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato" };
    return await togliEvento({ fetch: fetchT, token: await getAccessToken(refreshToken), id, title, start });
  } catch (error) {
    console.error("Google Calendar: cancellazione saltata:", error.message);
    return { ok: false, motivo: "errore" };
  }
}

// L'impegno modificato o spostato in Jarvis si aggiorna subito anche su Google Calendar.
export async function updateGoogleCalendarEvent({ id, title, start, end, oldTitle, oldStart }) {
  try {
    if (!title || !start || Number.isNaN(new Date(start).getTime())) return { ok: false, motivo: "errore" };
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato" };
    return await aggiornaEvento({
      fetch: fetchT,
      token: await getAccessToken(refreshToken),
      id,
      body: corpoEvento({ title, start, end }),
      oldTitle,
      oldStart,
    });
  } catch (error) {
    console.error("Google Calendar: aggiornamento saltato:", error.message);
    return { ok: false, motivo: "errore" };
  }
}

// Cerca eventi sul calendario principale di Google (per spostare o cancellare da Jarvis anche eventi creati fuori da Jarvis).
export async function findGooglePrimaryEvents({ q = "", timeMin, timeMax }) {
  try {
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato", items: [] };
    return await cercaEventiGoogle({ fetch: fetchT, token: await getAccessToken(refreshToken), q, timeMin, timeMax });
  } catch (error) {
    console.error("Google Calendar: ricerca saltata:", error.message);
    return { ok: false, motivo: "errore", items: [] };
  }
}

export async function patchGooglePrimaryEvent({ googleId, title, start, end }) {
  try {
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato" };
    const patch = {
      ...(title ? { summary: String(title).trim().slice(0, 200) } : {}),
      ...(start ? { start: { dateTime: new Date(start).toISOString() } } : {}),
      ...(end ? { end: { dateTime: new Date(end).toISOString() } } : {}),
    };
    return await aggiornaEventoGoogleDiretto({ fetch: fetchT, token: await getAccessToken(refreshToken), googleId, body: patch });
  } catch (error) {
    console.error("Google Calendar: modifica diretta saltata:", error.message);
    return { ok: false, motivo: "errore" };
  }
}

export async function deleteGooglePrimaryEvent({ googleId }) {
  try {
    const { refreshToken } = await readTicketAlertsConfig();
    if (!refreshToken) return { ok: false, motivo: "non-collegato" };
    return await togliEventoGoogleDiretto({ fetch: fetchT, token: await getAccessToken(refreshToken), googleId });
  } catch (error) {
    console.error("Google Calendar: eliminazione diretta saltata:", error.message);
    return { ok: false, motivo: "errore" };
  }
}
