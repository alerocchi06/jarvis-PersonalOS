// Mark XI.2 · Stato trasparente e idempotente della sincronizzazione con Google Calendar.
// Distingue sempre:
// - "Sincronizzato con Google" (stato: "sincronizzato")
// - "Salvato su Jarvis" (stato: "solo-jarvis", con riprovabile: true se Google era giù)
// - "Collegamento da ripristinare" (stato: "da-ripristinare", se 401/403 permesso scaduto)
// Usa sempre lo stesso idEvento(id) e gestisce 409 Conflict con PATCH, così un secondo
// tentativo non crea mai un duplicato né su Jarvis né su Google.
import { idEvento } from "./googleEvento.js";

const BASE = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const conTimeout = (init = {}) => (init?.signal || typeof AbortSignal?.timeout !== "function" ? init : { ...init, signal: AbortSignal.timeout(12000) });

export const ETICHETTE_SYNC_GOOGLE = {
  sincronizzato: "Sincronizzato con Google",
  "solo-jarvis": "Salvato su Jarvis",
  "da-ripristinare": "Collegamento da ripristinare",
};

export function classificaEsitoGoogle(esito) {
  if (esito?.ok) {
    return {
      ok: true,
      stato: "sincronizzato",
      etichetta: ETICHETTE_SYNC_GOOGLE.sincronizzato,
      id: esito.id || null,
      giaEsistente: Boolean(esito.giaEsistente),
      riprovabile: false,
      motivo: null,
    };
  }
  const motivo = esito?.motivo || "errore";
  if (motivo === "permesso") {
    return {
      ok: false,
      stato: "da-ripristinare",
      etichetta: ETICHETTE_SYNC_GOOGLE["da-ripristinare"],
      id: null,
      giaEsistente: false,
      riprovabile: false,
      motivo: "permesso",
    };
  }
  return {
    ok: false,
    stato: "solo-jarvis",
    etichetta: ETICHETTE_SYNC_GOOGLE["solo-jarvis"],
    id: null,
    giaEsistente: false,
    riprovabile: motivo === "errore",
    motivo,
  };
}

// Invio idempotente su Google Calendar: usa sempre idEvento(id); se 409 (già presente su Google),
// aggiorna quell'unico evento con PATCH senza mai crearne un secondo.
export async function inviaEventoGoogleIdempotente({ fetch, token, id, body }) {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const nostro = idEvento(id);
  try {
    const res = await fetch(BASE, conTimeout({
      method: "POST",
      headers,
      body: JSON.stringify({ ...body, ...(nostro ? { id: nostro } : {}) }),
    }));
    if (res.status === 401 || res.status === 403) {
      return classificaEsitoGoogle({ ok: false, motivo: "permesso" });
    }
    if (res.status === 409 && nostro) {
      const rp = await fetch(`${BASE}/${encodeURIComponent(nostro)}`, conTimeout({
        method: "PATCH",
        headers,
        body: JSON.stringify(body),
      }));
      if (rp.status === 401 || rp.status === 403) {
        return classificaEsitoGoogle({ ok: false, motivo: "permesso" });
      }
      if (rp.ok) {
        const d = await rp.json().catch(() => ({}));
        return classificaEsitoGoogle({ ok: true, id: d.id || nostro, giaEsistente: true });
      }
      return classificaEsitoGoogle({ ok: false, motivo: "errore" });
    }
    if (!res.ok) {
      return classificaEsitoGoogle({ ok: false, motivo: "errore" });
    }
    const dati = await res.json().catch(() => ({}));
    return classificaEsitoGoogle({ ok: true, id: dati.id || nostro || null });
  } catch {
    return classificaEsitoGoogle({ ok: false, motivo: "errore" });
  }
}

// Riprova SOLO il passaggio Google mancante per un evento già salvato su Jarvis (stesso id).
export async function riprovaSoloGoogle({ evento, pushFn }) {
  if (!evento?.id || !evento?.title || !evento?.start) {
    return classificaEsitoGoogle({ ok: false, motivo: "errore" });
  }
  const raw = await pushFn({
    id: evento.id,
    title: evento.title,
    start: evento.start,
    end: evento.end,
  });
  return classificaEsitoGoogle(raw);
}
