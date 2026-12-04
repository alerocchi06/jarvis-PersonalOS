"use client";

import { useState } from "react";

// "Esci da tutti gli altri dispositivi" (dic 2026): per un telefono perso o un accesso che non riconosci. Chiede la password e chiama
// /api/sessione/esci-ovunque, che cambia l'impronta della sessione (lib/sessioneImpronta.js): gli altri accessi cadono entro un
// minuto, questo resta dentro. Sta in Impostazioni → Profilo e aspetto, scheda App (components/SettingsProfilo.js).
export default function EsciOvunque() {
  const [aperto, setAperto] = useState(false);
  const [password, setPassword] = useState("");
  const [stato, setStato] = useState(null);   // null | "invio" | "fatto" | messaggio d'errore

  async function conferma(e) {
    e.preventDefault();
    if (!password) return;
    setStato("invio");
    try {
      const r = await fetch("/api/sessione/esci-ovunque", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setStato(d.error || "non riuscito — riprova"); return; }
      setPassword("");
      setStato("fatto");
    } catch {
      setStato("nessuna connessione — riprova");
    }
  }

  return (
    <div className="settings-note">
      <span className="settings-note-label">Altri dispositivi</span>
      <span className="settings-note-body">
        {stato === "fatto" ? (
          "Fatto: gli altri accessi si chiudono entro un minuto. Qui resti dentro."
        ) : !aperto ? (
          <button type="button" className="refresh-btn" onClick={() => setAperto(true)}>Esci da tutti gli altri</button>
        ) : (
          <form onSubmit={conferma} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className="settings-field" style={{ flex: "1 1 150px", margin: 0 }}>{/* stesso aspetto degli altri campi delle Impostazioni */}
              <input type="password" autoComplete="current-password" placeholder="La tua password" aria-label="Password per confermare" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            </span>
            <button type="submit" className="refresh-btn" disabled={!password || stato === "invio"}>{stato === "invio" ? "…" : "Conferma"}</button>
            <button type="button" className="refresh-btn" onClick={() => { setAperto(false); setPassword(""); setStato(null); }}>Annulla</button>
            {stato && stato !== "invio" && <span className="settings-error" role="alert">{stato}</span>}
          </form>
        )}
      </span>
    </div>
  );
}
