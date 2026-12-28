"use client";

import { useEffect, useRef, useState } from "react";
import { PERSONALIZZA_STORAGE_KEY, INTERESSI_BASE } from "@/lib/personalizzaUtente";

const voci = [
  ["universita", "Università", "Mostra la sezione e gli strumenti di studio."],
  ["calcio", "Calcio", "Partite in Home e notizie di Serie A."],
  ["f1", "Formula 1", "Gran Premi in Home e notizie dai circuiti."],
  ["tennis", "Tennis", "Notizie e risultati da Ubitennis."],
  ["mercati", "Mercati", "Notizie di finanza dal Sole 24 Ore."],
];

export default function SceltaInteressi({ applica }) {
  const box = useRef(null);
  const [scelte, scegli] = useState(INTERESSI_BASE);
  const [occupato, impostaOccupato] = useState(false);
  const [errore, segnala] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function leggi(manuale) {
      segnala("");
      try {
        const r = await fetch("/api/personalizza", { cache: "no-store", signal: controller.signal });
        if (!r.ok) throw Error();
        const { config } = await r.json();
        if (controller.signal.aborted) return;
        scegli(config.interessi || INTERESSI_BASE);
        if (config.interessi) applica(config.interessi);
        if (manuale || !config.interessi) box.current?.showModal();
      } catch {
        if (manuale && !controller.signal.aborted) {
          segnala("Non riesco a leggere le preferenze. Chiudi e riprova.");
          box.current?.showModal();
        }
      }
    }
    const apri = () => leggi(true);
    window.addEventListener("jarvis:interessi", apri);
    leggi(false);
    return () => {
      controller.abort();
      window.removeEventListener("jarvis:interessi", apri);
    };
  }, [applica]);

  async function salva() {
    impostaOccupato(true);
    try {
      const r = await fetch("/api/personalizza", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interessi: scelte }),
      });
      if (!r.ok) throw Error();
      const { config } = await r.json();
      if (!config?.interessi) throw Error();
      try { localStorage.setItem(PERSONALIZZA_STORAGE_KEY, JSON.stringify(config)); } catch {}
      applica(config.interessi);
      box.current?.close();
    } catch {
      segnala("Salvataggio non riuscito. Riprova.");
    } finally { impostaOccupato(false); }
  }

  return (
    <dialog ref={box} aria-labelledby="titolo-interessi" onCancel={e => { if (occupato) e.preventDefault(); }}
      style={{ margin: "auto", width: "min(440px, 92vw)", maxHeight: "90dvh", overflowY: "auto", padding: 22, boxSizing: "border-box", borderRadius: 22, background: "var(--bg-card)", color: "var(--text)", border: "1px solid var(--border)", boxShadow: "0 16px 70px #0004" }}>
      <h2 id="titolo-interessi" style={{ fontFamily: "var(--font-display)", fontSize: 24 }}>Cosa ti interessa?</h2>
      <p style={{ margin: "8px 0 16px", color: "var(--text-dim)" }}>Puoi cambiare le scelte in Impostazioni → Profilo. I dati e gli avvisi già impostati restano attivi.</p>
      {voci.map(([id, titolo, testo]) => (
        <label key={id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderTop: "1px solid var(--border)", cursor: "pointer" }}>
          <span style={{ flex: 1 }}><strong>{titolo}</strong><span style={{ display: "block", fontSize: 14, marginTop: 3, color: "var(--text-dim)" }}>{testo}</span></span>
          <input type="checkbox" aria-label={titolo} checked={scelte[id]} disabled={occupato}
            style={{ width: 22, height: 22, accentColor: "var(--accent)" }}
            onChange={() => scegli(s => ({ ...s, [id]: !s[id] }))} />
        </label>
      ))}
      {errore && <p role="alert">{errore}</p>}
      <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
        <button type="button" disabled={occupato} onClick={() => box.current.close()} style={{ minHeight: 44, padding: "0 12px", color: "inherit", background: "transparent", border: 0 }}>Chiudi</button>
        <button type="button" disabled={occupato || errore.startsWith("Non riesco")} onClick={salva} style={{ flex: 1, minHeight: 44, borderRadius: 14, background: "var(--accent)", color: "var(--ink)", border: 0, fontWeight: 700 }}>{occupato ? "Salvo…" : "Salva scelte"}</button>
      </div>
    </dialog>
  );
}
