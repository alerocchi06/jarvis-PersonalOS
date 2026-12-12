// Togliere da Google Calendar un impegno cancellato in Jarvis (7 dic 2026: prima spariva da Apple ma restava su Google).
// Senza colonne nuove: l'evento si crea con un id scelto da noi (quello dell'impegno senza trattini; Google accetta a-v e 0-9).
// Gli eventi creati prima hanno un id a caso: si cercano per ora e titolo, e si toccano SOLO quelli scritti da Jarvis.
// Il fetch arriva da fuori: provato con un Google finto in tests/googleEvento.test.mjs.

const BASE = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
export const FIRMA = "Creato da Jarvis";
const conTimeout = (init = {}) => (init?.signal || typeof AbortSignal?.timeout !== "function" ? init : { ...init, signal: AbortSignal.timeout(12000) });

export function idEvento(appuntamentoId) {
  const id = String(appuntamentoId || "").replace(/-/g, "").toLowerCase();
  return /^[a-v0-9]{5,1024}$/.test(id) ? id : null;
}

export async function togliEvento({ fetch, token, id, title, start }) {
  const headers = { Authorization: `Bearer ${token}` };
  const senzaPermesso = (r) => r.status === 401 || r.status === 403;
  const cancella = (googleId) => fetch(`${BASE}/${encodeURIComponent(googleId)}`, conTimeout({ method: "DELETE", headers }));

  const nostro = idEvento(id);
  if (nostro) {
    const r = await cancella(nostro);
    if (r.ok) return { ok: true, tolti: 1 };
    if (senzaPermesso(r)) return { ok: false, motivo: "permesso" };
    if (r.status !== 404 && r.status !== 410) return { ok: false, motivo: "errore" };
  }

  const quando = Date.parse(start);
  if (Number.isNaN(quando)) return { ok: true, tolti: 0 };
  const cerca = new URLSearchParams({ timeMin: new Date(quando - 60000).toISOString(), timeMax: new Date(quando + 60000).toISOString(), singleEvents: "true", maxResults: "50" });
  const res = await fetch(`${BASE}?${cerca}`, conTimeout({ headers }));
  if (senzaPermesso(res)) return { ok: false, motivo: "permesso" };
  if (!res.ok) return { ok: false, motivo: "errore" };
  const nome = String(title || "").trim().slice(0, 200) || "Appuntamento";
  const doppioni = ((await res.json()).items || []).filter((e) => e.description === FIRMA && e.summary === nome && Date.parse(e.start?.dateTime) === quando);
  let tolti = 0;
  for (const e of doppioni) if ((await cancella(e.id)).ok) tolti += 1;
  return { ok: true, tolti };
}

// Aggiorna (sposta/rinomina) su Google Calendar un impegno di Jarvis; se aveva un id vecchio lo ritrova per titolo e ora;
// se non c'è ancora su Google lo crea così i due calendari restano allineati.
export async function aggiornaEvento({ fetch, token, id, body, oldTitle, oldStart }) {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const senzaPermesso = (r) => r.status === 401 || r.status === 403;
  const patch = (googleId) => fetch(`${BASE}/${encodeURIComponent(googleId)}`, conTimeout({ method: "PATCH", headers, body: JSON.stringify(body) }));

  const nostro = idEvento(id);
  if (nostro) {
    const r = await patch(nostro);
    if (r.ok) return { ok: true, id: nostro, azione: "aggiornato" };
    if (senzaPermesso(r)) return { ok: false, motivo: "permesso" };
    if (r.status !== 404 && r.status !== 410) return { ok: false, motivo: "errore" };
  }

  const quando = Date.parse(oldStart);
  if (!Number.isNaN(quando)) {
    const cerca = new URLSearchParams({ timeMin: new Date(quando - 60000).toISOString(), timeMax: new Date(quando + 60000).toISOString(), singleEvents: "true", maxResults: "50" });
    const res = await fetch(`${BASE}?${cerca}`, conTimeout({ headers: { Authorization: `Bearer ${token}` } }));
    if (senzaPermesso(res)) return { ok: false, motivo: "permesso" };
    if (res.ok) {
      const nome = String(oldTitle || "").trim().slice(0, 200) || "Appuntamento";
      const trovato = ((await res.json()).items || []).find((e) => e.description === FIRMA && e.summary === nome && Date.parse(e.start?.dateTime) === quando);
      if (trovato?.id) {
        const rp = await patch(trovato.id);
        if (rp.ok) return { ok: true, id: trovato.id, azione: "aggiornato" };
        if (senzaPermesso(rp)) return { ok: false, motivo: "permesso" };
      }
    }
  }

  // Non trovato su Google Calendar: lo creiamo adesso con l'id deterministico di Jarvis.
  const rc = await fetch(BASE, conTimeout({
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, ...(nostro ? { id: nostro } : {}) }),
  }));
  if (senzaPermesso(rc)) return { ok: false, motivo: "permesso" };
  if (!rc.ok) return { ok: false, motivo: "errore" };
  const dati = await rc.json().catch(() => ({}));
  return { ok: true, id: dati.id || nostro || null, azione: "creato" };
}

// Cerca eventi sul calendario principale di Google (anche quelli creati fuori da Jarvis, per poterli spostare o cancellare dopo Conferma).
export async function cercaEventiGoogle({ fetch, token, q = "", timeMin, timeMax, maxResults = 25 }) {
  const params = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", maxResults: String(maxResults) });
  if (timeMin) params.set("timeMin", timeMin);
  if (timeMax) params.set("timeMax", timeMax);
  if (q && String(q).trim()) params.set("q", String(q).trim().slice(0, 120));
  const res = await fetch(`${BASE}?${params.toString()}`, conTimeout({ headers: { Authorization: `Bearer ${token}` } }));
  if (res.status === 401 || res.status === 403) return { ok: false, motivo: "permesso", items: [] };
  if (!res.ok) return { ok: false, motivo: "errore", items: [] };
  const data = await res.json().catch(() => ({}));
  return { ok: true, items: Array.isArray(data.items) ? data.items : [] };
}

export async function aggiornaEventoGoogleDiretto({ fetch, token, googleId, body }) {
  const res = await fetch(`${BASE}/${encodeURIComponent(googleId)}`, conTimeout({
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  if (res.status === 401 || res.status === 403) return { ok: false, motivo: "permesso" };
  if (res.status === 404 || res.status === 410) return { ok: false, motivo: "non-trovato" };
  if (!res.ok) return { ok: false, motivo: "errore" };
  return { ok: true };
}

export async function togliEventoGoogleDiretto({ fetch, token, googleId }) {
  const res = await fetch(`${BASE}/${encodeURIComponent(googleId)}`, conTimeout({
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  }));
  if (res.status === 401 || res.status === 403) return { ok: false, motivo: "permesso" };
  if (res.status === 404 || res.status === 410) return { ok: false, motivo: "non-trovato" };
  if (!res.ok) return { ok: false, motivo: "errore" };
  return { ok: true };
}
