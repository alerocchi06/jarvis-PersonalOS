"use client";

import { useState } from "react";
import { giornoDi } from "@/lib/rimanda";
import { pattoDi, conPatto } from "@/lib/patti";

// Il patto di un task (5 dic 2026, lib/patti.js), nel pannello di dettaglio (components/TaskPannello.js): "se non lo fai entro il
// giorno X, N € a qualcuno". Serve un giorno (Rimanda). Le etichette si aggiornano anche nel campo di testo del pannello (tagsText),
// altrimenti una modifica successiva delle etichette cancellerebbe il patto.
export default function PattoTask({ form, saveForm, setForm }) {
  const [aperto, setAperto] = useState(false);
  const [persona, setPersona] = useState("");
  const [importo, setImporto] = useState("");
  if (form.completedAt) return null;
  const giorno = giornoDi(form);
  const patto = pattoDi(form);

  function salva(nuovo) {
    const tags = conPatto(form.tags, nuovo);
    saveForm({ tags });
    setForm((f) => (f ? { ...f, tagsText: tags.join(", ") } : f));
  }

  if (!giorno) return <p className="dim patto-nota">🤝 Per fare un patto con te stesso, prima scegli il giorno con «Rimanda».</p>;
  const data = new Date(`${giorno}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });
  if (patto) {
    return (
      <div className="patto-box">
        <span>🤝 Patto: se non lo fai entro {data}, <b>{patto.importo} €</b> a <b>{patto.persona}</b>.</span>
        <button type="button" className="patto-btn" onClick={() => salva(null)}>togli</button>
      </div>
    );
  }
  if (!aperto) return <button type="button" className="patto-btn patto-apri" onClick={() => setAperto(true)}>🤝 Fai un patto con te stesso</button>;
  return (
    <form className="patto-box patto-form" onSubmit={(e) => { e.preventDefault(); salva({ importo, persona }); setAperto(false); }}>
      <span className="dim">Se non lo fai entro {data}…</span>
      <input type="number" min="1" max="1000" step="0.5" inputMode="decimal" placeholder="€" aria-label="Quanto" value={importo} onChange={(e) => setImporto(e.target.value)} />
      <input type="text" placeholder="a chi (es. Marco)" aria-label="A chi" value={persona} onChange={(e) => setPersona(e.target.value)} maxLength={40} />
      <button type="submit" className="patto-btn" disabled={!(Number(importo) > 0) || !persona.trim()}>Patto</button>
      <button type="button" className="patto-btn" onClick={() => setAperto(false)}>Annulla</button>
    </form>
  );
}
