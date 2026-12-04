"use client";

import { useRef, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";

// Un "mini task" scritto direttamente dalla Home (richiesta di Luca per Profilo3): una riga, Invio, e il task è creato come tutti gli altri
// (stessa lista, stessa scheda Task, compare subito nella giornata qui sotto). Nessun modello: è una scrittura diretta.
export default function MiniTask() {
  const [testo, setTesto] = useState("");
  const [stato, setStato] = useState("");   // "", "salvo", "ok", "errore"
  const timer = useRef(null);

  async function aggiungi(e) {
    e.preventDefault();
    const title = testo.trim().slice(0, 200);
    if (!title || stato === "salvo") return;
    setStato("salvo");
    try {
      const r = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) });
      if (!r.ok) throw new Error("no");
      setTesto("");
      setStato("ok");
      notifyCapture();
    } catch { setStato("errore"); }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStato(""), 2200);
  }

  return (
    <form className="mini-task" onSubmit={aggiungi} aria-label="Nuovo mini task">
      <input className="mini-task-input" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Scrivi un task veloce…" maxLength={200} enterKeyHint="done" aria-label="Task veloce" />
      <button type="submit" className="mini-task-btn" disabled={!testo.trim() || stato === "salvo"}>{stato === "salvo" ? "…" : "Aggiungi"}</button>
      <span className={`mini-task-esito${stato ? " on" : ""}`} role="status">{stato === "ok" ? "Aggiunto ai task ✓" : stato === "errore" ? "Non riuscito, riprova" : ""}</span>
    </form>
  );
}
