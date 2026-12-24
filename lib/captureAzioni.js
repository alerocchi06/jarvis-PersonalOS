// Mark XII · Gestore azioni della barra comandi separato dalla UI e dalla voce.
// Tutte le funzioni ricevono fetchImpl dall'esterno: 100% verificabili con test automatici
// (incluse simulazioni di rete assente e sequenze ripetute senza duplicati).
import { creaGuardiaAntiDuplicati } from "./dialogoMultiAzione.js";

export function creaEsecutoreAzioniBarra({ finestraDuplicatiMs = 15000 } = {}) {
  const guardia = creaGuardiaAntiDuplicati({ finestraMs: finestraDuplicatiMs });

  return {
    guardia,
    // Esegue le catture UNA ALLA VOLTA (mai in parallelo: /api/capture usa updateState()).
    // Se la stessa sequenza è già in corso o appena completata, la salta senza duplicare nulla.
    async eseguiCattureInFila({ fragments, fetchImpl = globalThis.fetch, now = Date.now() }) {
      const lista = (Array.isArray(fragments) ? fragments : []).map((f) => String(f || "").trim()).filter(Boolean);
      const avvio = guardia.inizia(lista, now);
      if (!avvio.consentita) {
        return {
          saltata: true,
          motivo: avvio.motivo,
          count: 0,
          totale: lista.length,
          falliti: [],
          offline: false,
          risultati: [],
        };
      }

      let count = 0;
      const falliti = [];
      const risultati = [];
      let offline = false;

      try {
        for (const fragment of lista) {
          let res = null;
          try {
            res = await fetchImpl("/api/capture", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: fragment }),
            });
          } catch {
            offline = true;
          }
          if (res?.ok) {
            count += 1;
            const data = await res.json().catch(() => ({}));
            risultati.push({ fragment, ok: true, data });
          } else {
            falliti.push(fragment);
            risultati.push({ fragment, ok: false, data: null });
          }
        }
        // Registra come completata (bloccando duplicati) solo se almeno un'azione è andata a buon fine e zero falliti.
        guardia.completa(avvio.chiave, { successo: count > 0 && falliti.length === 0, now: Date.now() });
        return {
          saltata: false,
          motivo: null,
          count,
          totale: lista.length,
          falliti,
          offline,
          risultati,
        };
      } catch (err) {
        guardia.completa(avvio.chiave, { successo: false, now: Date.now() });
        throw err;
      }
    },

    async annullaUltimaCattura({ destinazione, recordId, fetchImpl = globalThis.fetch }) {
      const res = await fetchImpl("/api/capture/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinazione, recordId }),
      });
      if (!res?.ok) throw new Error("annullamento fallito");
      return true;
    },

    async spostaCattura({ payload, fetchImpl = globalThis.fetch }) {
      const res = await fetchImpl("/api/capture/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res?.ok) throw new Error("spostamento fallito");
      return true;
    },
  };
}
