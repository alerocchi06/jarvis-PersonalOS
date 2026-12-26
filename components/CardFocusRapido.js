"use client";

import { useEffect, useRef, useState } from "react";
import {
  FOCUS_STORAGE_KEY,
  PRESET_FOCUS,
  creaSessioneFocus,
  mettiInPausaFocus,
  riprendiFocus,
  statoFocus,
} from "@/lib/focusTimer";

// Suono campana dolce via Web Audio API (zero file audio, funziona offline).
function suonaCampanaFocus() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.15);
    setTimeout(() => ctx.close().catch(() => {}), 1400);
  } catch {}
}

// Scheda compatta Timer Focus (15 / 25 / 50 min + Pausa 5): zero AI, persistita in localStorage.
export default function CardFocusRapido() {
  const [sessione, setSessione] = useState(null);
  const [adesso, setAdesso] = useState(() => Date.now());
  const suonatoRef = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FOCUS_STORAGE_KEY);
      if (raw) setSessione(JSON.parse(raw));
    } catch {}
  }, []);

  const salva = (next) => {
    setSessione(next);
    suonatoRef.current = false;
    try {
      if (next) localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(FOCUS_STORAGE_KEY);
    } catch {}
  };

  const info = statoFocus(sessione, adesso);

  useEffect(() => {
    if (info.stato !== "in_corso") return undefined;
    const id = setInterval(() => setAdesso(Date.now()), 1000);
    return () => clearInterval(id);
  }, [info.stato]);

  useEffect(() => {
    if (info.stato === "finito" && !suonatoRef.current) {
      suonatoRef.current = true;
      suonaCampanaFocus();
    }
  }, [info.stato]);

  return (
    <div className="card c6" id="card-focus-rapido">
      <div className="card-head">
        <h3 className="card-title">⏱️ Focus rapido</h3>
        {info.stato !== "fermo" && (
          <span className="card-sub" style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700, fontSize: 18, color: "var(--accent)" }}>
            {info.stato === "finito" ? "Finito ✓" : info.testo}
          </span>
        )}
      </div>

      {info.stato === "fermo" ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {PRESET_FOCUS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="refresh-btn"
              style={{ minHeight: 40, flex: "1 1 88px" }}
              onClick={() => { setAdesso(Date.now()); salva(creaSessioneFocus(p.minuti, { etichetta: p.nome })); }}
            >
              {p.nome}
            </button>
          ))}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          <div
            role="progressbar"
            aria-valuenow={info.perc}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Avanzamento sessione focus"
            style={{ height: 6, borderRadius: 999, background: "var(--bg-sunken)", overflow: "hidden" }}
          >
            <div style={{ width: `${info.perc}%`, height: "100%", background: "var(--accent)", transition: "width 0.4s ease" }} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {info.stato === "in_corso" && (
              <button type="button" className="refresh-btn" style={{ minHeight: 40, flex: "1 1 110px" }} onClick={() => salva(mettiInPausaFocus(sessione, Date.now()))}>
                Pausa
              </button>
            )}
            {info.stato === "pausa" && (
              <button type="button" className="refresh-btn" style={{ minHeight: 40, flex: "1 1 110px" }} onClick={() => { setAdesso(Date.now()); salva(riprendiFocus(sessione, Date.now())); }}>
                Riprendi
              </button>
            )}
            <button type="button" className="refresh-btn" style={{ minHeight: 40, flex: "1 1 110px" }} onClick={() => salva(null)}>
              {info.stato === "finito" ? "Nuova sessione" : "Ferma"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
