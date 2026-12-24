"use client";

import { useState } from "react";
import {
  COLLEGAMENTI_DEFAULT,
  DATI_SINTETICI_SCHEDA,
  preparaStatoNuovaScheda,
} from "@/lib/nuovaScheda";

// Mark XIV.1 (D01–D02) — Prototipo interno della Nuova Scheda essenziale di Jarvis.
// Usa solo dati sintetici locali (zero chiamate al server o AI al caricamento) per confrontare
// Variante A (anello centrale) e Variante B (prossimo impegno) prima di decidere se farne un'estensione.
export default function NuovaSchedaPrototipo() {
  const [variante, setVariante] = useState("A");
  const [schermoCondiviso, setSchermoCondiviso] = useState(false);
  const [spuntiAttivi, setSpuntiAttivi] = useState(true);
  const [senzaImpegno, setSenzaImpegno] = useState(false);
  const [query, setQuery] = useState("");
  const [esitoRicerca, setEsitoRicerca] = useState("");

  const stato = preparaStatoNuovaScheda({
    variante,
    impegno: senzaImpegno ? null : DATI_SINTETICI_SCHEDA.prossimoImpegno,
    ripresa: senzaImpegno ? null : DATI_SINTETICI_SCHEDA.ripresa,
    schermoCondiviso,
    spuntiAttivi,
    autenticato: true,
    serverRaggiungibile: true,
  });

  function cerca(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setEsitoRicerca(`Prototipo locale: aprirei Jarvis con la richiesta «${q}».`);
    setQuery("");
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        color: "var(--text)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 20px",
        gap: 24,
      }}
    >
      <div style={{ width: "100%", maxWidth: 640, display: "flex", flexDirection: "column", gap: 22 }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 700, margin: 0, letterSpacing: "-0.02em" }}>
            Jarvis
          </h1>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="group" aria-label="Opzioni prototipo">
            <button
              type="button"
              onClick={() => setVariante(variante === "A" ? "B" : "A")}
              style={{ minHeight: 40, padding: "0 14px", borderRadius: 999, border: "1px solid var(--border-strong)", background: "var(--bg-sunken)", color: "var(--text)", cursor: "pointer", fontWeight: 600 }}
            >
              Variante {variante} → passa a {variante === "A" ? "B" : "A"}
            </button>
            <button
              type="button"
              onClick={() => setSchermoCondiviso((v) => !v)}
              aria-pressed={schermoCondiviso}
              style={{ minHeight: 40, padding: "0 14px", borderRadius: 999, border: "1px solid var(--border)", background: schermoCondiviso ? "var(--accent)" : "var(--bg-sunken)", color: schermoCondiviso ? "var(--ink)" : "var(--text)", cursor: "pointer", fontWeight: 600 }}
            >
              {schermoCondiviso ? "Schermo condiviso ON" : "Schermo condiviso"}
            </button>
          </div>
        </header>

        <section
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border)",
            borderRadius: 24,
            padding: 28,
            display: "flex",
            flexDirection: "column",
            alignItems: stato.variante === "A" ? "center" : "stretch",
            textAlign: stato.variante === "A" ? "center" : "left",
            gap: 18,
          }}
        >
          {stato.variante === "A" ? (
            <div
              aria-hidden="true"
              style={{
                width: 84,
                height: 84,
                borderRadius: "50%",
                border: "3px solid var(--accent)",
                boxShadow: "0 0 24px color-mix(in srgb, var(--accent) 28%, transparent)",
                display: "grid",
                placeItems: "center",
                fontWeight: 700,
                fontSize: 22,
              }}
            >
              ✦
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 12, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Prossimo impegno (dati sintetici)
              </div>
              {stato.impegnoVisibile ? (
                <div style={{ marginTop: 6 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{stato.impegnoVisibile.titolo}</div>
                  <div style={{ fontSize: 14, color: "var(--text-dim)", marginTop: 2 }}>{stato.impegnoVisibile.orario}</div>
                </div>
              ) : (
                <div style={{ fontSize: 15, color: "var(--text-dim)", marginTop: 6 }}>
                  {schermoCondiviso ? "Dettagli nascosti in modalità schermo condiviso." : "Nessun impegno immediato."}
                </div>
              )}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: stato.variante === "A" ? "center" : "flex-start" }}>
            <a
              href={stato.azionePrincipale.href}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 44,
                padding: "0 20px",
                borderRadius: 14,
                background: "var(--accent)",
                color: "var(--ink)",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              {stato.azionePrincipale.etichetta}
            </a>
            {stato.azionePrincipale.descrizione && (
              <span style={{ fontSize: 13, color: "var(--text-dim)" }}>{stato.azionePrincipale.descrizione}</span>
            )}
          </div>

          <form onSubmit={cerca} style={{ width: "100%", display: "flex", gap: 8 }}>
            <input
              type="text"
              aria-label="Chiedi o cerca in Jarvis"
              placeholder="Chiedi o segna qualcosa…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ flex: 1, minHeight: 44, padding: "0 14px", borderRadius: 14, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)", fontSize: 15 }}
            />
            <button
              type="submit"
              style={{ minHeight: 44, padding: "0 18px", borderRadius: 14, border: 0, background: "var(--bg-sunken)", color: "var(--text)", fontWeight: 600, cursor: "pointer" }}
            >
              Vai
            </button>
          </form>

          {esitoRicerca && (
            <div style={{ fontSize: 13, color: "var(--text-dim)" }} role="status">{esitoRicerca}</div>
          )}
        </section>

        <nav aria-label="Collegamenti rapidi" style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          {COLLEGAMENTI_DEFAULT.map((c) => (
            <a
              key={c.id}
              href={c.url}
              style={{ minHeight: 40, padding: "0 16px", borderRadius: 12, border: "1px solid var(--border)", background: "var(--bg-card)", color: "var(--text)", textDecoration: "none", display: "inline-flex", alignItems: "center", fontSize: 14, fontWeight: 600 }}
            >
              {c.nome}
            </a>
          ))}
        </nav>

        <footer style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", fontSize: 12.5, color: "var(--text-dim)" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40 }}>
            <input type="checkbox" checked={spuntiAttivi} onChange={(e) => setSpuntiAttivi(e.target.checked)} />
            Spunti attivi
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40 }}>
            <input type="checkbox" checked={senzaImpegno} onChange={(e) => setSenzaImpegno(e.target.checked)} />
            Simula senza impegni
          </label>
        </footer>
      </div>
    </main>
  );
}
