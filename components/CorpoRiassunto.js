"use client";

import { useState } from "react";
import { getTodayKey } from "@/lib/date";
import { riassuntoMedico } from "@/lib/riassuntoMedico";

// "Riassunto per il medico" (5 dic 2026, lib/riassuntoMedico.js): un tocco compone il testo degli ultimi 14 giorni (sonno, peso, passi,
// allenamenti, pasti) da copiare dove vuoi. Legge i dati solo al tocco; niente AI, niente invii. In Corpo, vista Oggi (ScreenCorpo.js).
export default function CorpoRiassunto() {
  const [testo, setTesto] = useState(null);
  const [stato, setStato] = useState(null);   // null | "carico" | "copiato" | "errore"

  async function apri() {
    setStato("carico");
    try {
      const d = await fetch("/api/health").then((r) => (r.ok ? r.json() : Promise.reject()));
      setTesto(riassuntoMedico(d.rows || [], { oggi: getTodayKey(), giorni: 14 }));
      setStato(null);
    } catch {
      setStato("errore");
    }
  }

  async function copia() {
    try { await navigator.clipboard.writeText(testo); setStato("copiato"); } catch { setStato("errore"); }
  }

  if (!testo) {
    return (
      <div className="corpo-riassunto">
        <button type="button" className="corpo-riassunto-apri" onClick={apri} disabled={stato === "carico"}>
          {stato === "carico" ? "Preparo…" : "📋 Riassunto per il medico"}
        </button>
        {stato === "errore" && <span className="settings-error" role="alert">Non riesco a leggere i dati, riprova.</span>}
      </div>
    );
  }
  return (
    <div className="corpo-riassunto aperto">
      <textarea readOnly value={testo} aria-label="Riassunto degli ultimi 14 giorni" rows={10} />
      <div className="corpo-riassunto-azioni">
        <button type="button" className="corpo-riassunto-apri primario" onClick={copia}>{stato === "copiato" ? "Copiato ✓" : "Copia"}</button>
        <button type="button" className="corpo-riassunto-apri" onClick={() => { setTesto(null); setStato(null); }}>Chiudi</button>
      </div>
    </div>
  );
}
