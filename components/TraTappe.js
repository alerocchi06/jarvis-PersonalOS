"use client";

import { useEffect, useState } from "react";
import { esitoTragitto } from "@/lib/tragitto";

// La riga fra due impegni in posti diversi (dic 2026, idea 33): "🚶 12 min a piedi · 5 in auto", in rosso se non c'è tempo.
// Chiede /api/tragitto una volta per coppia di luoghi (memoria qui sotto, per tutta l'apertura dell'app). Chi la usa:
// components/CardCalendario.js (vista del giorno).
const memoria = new Map();

export default function TraTappe({ da, a, minuti }) {
  const k = `${da}|${a}`;
  const [t, setT] = useState(() => memoria.get(k) ?? null);
  useEffect(() => {
    if (memoria.has(k)) { setT(memoria.get(k)); return; }
    let vivo = true;
    fetch("/api/tragitto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ da, a }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { const v = d?.trovato ? { piedi: d.piedi, auto: d.auto } : false; memoria.set(k, v); if (vivo) setT(v); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [k, da, a]);
  const esito = t ? esitoTragitto(t, minuti) : null;
  if (!esito) return null;
  return (
    <div className={`tra-tappe${esito.stretto ? " stretto" : ""}`} title={`Da ${da} a ${a}`}>
      <span aria-hidden="true">{esito.stretto ? "⚠" : "🚶"}</span> {esito.testo}
    </div>
  );
}
