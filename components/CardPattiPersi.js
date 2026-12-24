"use client";

import { useState } from "react";
import { pattiPersi, conPatto } from "@/lib/patti";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { avvisaNonSalvato } from "@/lib/avviso";

// I patti persi (5 dic 2026, lib/patti.js), in cima alla pagina Task: "Patto perso: segno 15 € di debito verso Marco?". Jarvis non lo
// fa da solo (con un Jarvis collegato il debito comparirebbe anche all'amico): sei tu a dire "sì" o ad annullare. Chi la usa:
// components/ScreenCRM.js, con i task che ha già caricato (nessuna lettura in più).
export default function CardPattiPersi({ tasks, setTasks }) {
  const [inCorso, setInCorso] = useState(null);
  const persi = pattiPersi(tasks, Date.now());
  if (!persi.length) return null;

  async function togliPatto(task) {
    try {
      const tags = conPatto(task.tags, null);
      const r = await fetch(`/api/tasks/${task.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tags }) });
      if (!r.ok) { avvisaNonSalvato("l'annullamento del patto"); return false; }
      const aggiornato = await r.json();
      setTasks((prima) => prima.map((t) => (t.id === aggiornato.id ? aggiornato : t)));
      return true;
    } catch {
      avvisaNonSalvato("l'annullamento del patto");
      return false;
    }
  }

  async function annulla(task) {
    setInCorso(task.id);
    try { await togliPatto(task); } finally { setInCorso(null); }
  }

  async function segna({ task, patto }) {
    setInCorso(task.id);
    try {
      const r = await fetch("/api/debts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ persona: patto.persona, importo: patto.importo, tipo: "debito", descrizione: `Patto perso: ${task.title}` }) });
      if (!r.ok) { avvisaNonSalvato("il debito del patto"); return; }
      if (await togliPatto(task)) notifyCapture();
    } catch {
      avvisaNonSalvato("il debito del patto");
    } finally {
      setInCorso(null);
    }
  }

  return (
    <div className="patti-persi" role="region" aria-label="Patti persi">
      {persi.map(({ task, patto }) => (
        <div key={task.id} className="patti-perso">
          <span>🤝 Patto perso: <b>{task.title}</b>. Segno <b>{patto.importo} €</b> di debito verso <b>{patto.persona}</b>?</span>
          <div className="patti-azioni">
            <button type="button" className="patto-btn primario" disabled={inCorso === task.id} onClick={() => segna({ task, patto })}>Sì, segna</button>
            <button type="button" className="patto-btn" disabled={inCorso === task.id} onClick={() => annulla(task)}>Annulla patto</button>
          </div>
        </div>
      ))}
    </div>
  );
}
