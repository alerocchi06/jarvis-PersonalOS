"use client";

import { useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { IconTarget } from "./icons";
import Sparkline from "./Sparkline";
import { avvisaNonSalvato } from "@/lib/avviso";
import { useDueTocchi } from "@/lib/dueTocchi";

function fmtEuro(n) {
  return `€ ${Math.round(n).toLocaleString("it-IT")}`;
}

const MONTHS_IT = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

// Nessuna chiamata al modello: una regressione lineare sulle istantanee del
// patrimonio già salvate (le stesse che disegnano lo sparkline sopra) dà il
// ritmo medio di crescita in €/giorno — da lì, quanto manca all'obiettivo
// diviso quel ritmo è la data prevista. Un conto onesto e verificabile, non
// una stima del modello che potrebbe inventare un numero plausibile.
function projectGoalCompletion(snapshots, current, targetAmount) {
  const remaining = targetAmount - current;
  if (remaining <= 0) return { status: "reached" };
  if (snapshots.length < 2) return { status: "pochi-dati" };

  const sorted = snapshots.slice().sort((a, b) => a.extractedAt.localeCompare(b.extractedAt));
  const t0 = new Date(sorted[0].extractedAt).getTime();
  const points = sorted.map((s) => ({ x: (new Date(s.extractedAt).getTime() - t0) / 86400000, y: s.netWorth }));
  const n = points.length;
  const sumX = points.reduce((a, p) => a + p.x, 0);
  const sumY = points.reduce((a, p) => a + p.y, 0);
  const sumXY = points.reduce((a, p) => a + p.x * p.y, 0);
  const sumXX = points.reduce((a, p) => a + p.x * p.x, 0);
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { status: "pochi-dati" };

  const slope = (n * sumXY - sumX * sumY) / denom; // € al giorno, in media
  if (slope <= 0) return { status: "fermo" };

  const daysNeeded = remaining / slope;
  return { status: "previsto", date: new Date(Date.now() + daysNeeded * 86400000), daysNeeded };
}

function fmtProjection(p) {
  if (p.status === "pochi-dati") return null;
  if (p.status === "reached") return "🎉 obiettivo già raggiunto";
  if (p.status === "fermo") return "di questo passo non lo raggiungerai — il patrimonio non sta crescendo";
  if (p.daysNeeded < 1) return "al ritmo attuale: entro oggi";
  if (p.daysNeeded < 45) return `al ritmo attuale: tra circa ${Math.round(p.daysNeeded)} giorni`;
  if (p.daysNeeded > 365 * 3) return "al ritmo attuale: tra più di 3 anni";
  return `al ritmo attuale: entro ${MONTHS_IT[p.date.getMonth()]} ${p.date.getFullYear()}`;
}

// Solo obiettivi di risparmio: quelli generici ("chiama il commercialista
// questa settimana"...) sono diventati task con un periodo (vedi
// lib/capture.js e ScreenCRM) — qui resta solo ciò che segue davvero il
// patrimonio, per questo la scheda vive in Finanze e non più in Home.
export default function CardObiettivi({ active }) {
  const [goals, setGoals] = useState([]);
  const [netWorth, setNetWorth] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Stesso ragionamento di CardFinanze: cambia con le scritture (che
  // avvisano), non col tempo.
  useAutoRefresh(load, 5 * 60 * 1000, active);

  async function load() {
    const [goalsData, financeData] = await Promise.all([
      cachedFetch("/api/goals"),
      cachedFetch("/api/finance"),
    ]);
    setGoals(goalsData.week || []);
    setNetWorth(financeData.latest?.netWorth ?? null);
    setSnapshots(financeData.snapshots || []);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  }

  async function submit() {
    if (submitting) return;
    const trimmed = text.trim();
    const amount = Number(targetAmount);
    if (!trimmed || !Number.isFinite(amount) || amount <= 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "week", text: trimmed, targetAmount: amount }),
      });
      const data = await res.json().catch(() => ({}));
      // se non salva, il modulo resta com'era (prima si svuotava lo stesso e quello che avevi scritto spariva) e lo si dice
      if (!res.ok) { avvisaNonSalvato("l'obiettivo"); return; }
      setGoals(data.week || []);
      notifyCapture();
      setText("");
      setTargetAmount("");
      setAdding(false);
    } catch {
      avvisaNonSalvato("l'obiettivo");
    } finally {
      setSubmitting(false);
    }
  }

  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  async function handleRemove(id) {
    const goal = goals.find((g) => g.id === id);
    if (!dueTocchi.chiedi(`goal-${id}`) || !goal) return;
    const res = await fetch(`/api/goals/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) { avvisaNonSalvato("l'obiettivo eliminato"); return; }
    const data = await res.json();
    setGoals(data.week || []);
    notifyCapture();
  }

  return (
    <div className="card c12" id="card-obiettivi">
      <div className="card-head">
        <h3 className="card-title"><IconTarget />Obiettivi di risparmio</h3>
        <button type="button" className="goal-add-toggle" onClick={() => setAdding((a) => !a)}>{adding ? "annulla" : "+ nuovo"}</button>
      </div>
      {goals.length === 0 && !adding && <span className="dim" style={{ fontSize: "12px" }}>Nessun obiettivo di risparmio ancora</span>}
      <div className="goal-group">
        {goals.map((g) => {
          const current = Math.max(0, (netWorth ?? g.startNetWorth) - g.startNetWorth);
          const pct = Math.min(100, Math.round((current / g.targetAmount) * 100));
          // Storico derivato dalle istantanee del patrimonio già salvate —
          // niente da registrare apposta per l'obiettivo, il progresso a
          // ogni istantanea passata è calcolabile con la stessa formula.
          const history = snapshots
            .slice()
            .sort((a, b) => a.extractedAt.localeCompare(b.extractedAt))
            .map((s) => Math.min(100, Math.max(0, ((s.netWorth - g.startNetWorth) / g.targetAmount) * 100)));
          const projectionLabel = fmtProjection(projectGoalCompletion(snapshots, current, g.targetAmount));
          return (
            <div className={`goal-row savings${pct >= 100 ? " done" : ""}`} key={g.id}>
              <div className="goal-savings">
                <div className="goal-savings-top">
                  <span className="goal-savings-text">{g.text}</span>
                  <button type="button" className={`goal-remove${dueTocchi.armato === `goal-${g.id}` ? " in-conferma" : ""}`} onClick={() => handleRemove(g.id)} aria-label={dueTocchi.armato === `goal-${g.id}` ? "Tocca di nuovo per eliminare" : "Elimina obiettivo"}>{dueTocchi.armato === `goal-${g.id}` ? "Elimina?" : "✕"}</button>
                </div>
                <div className="goal-savings-bar">
                  <div className="goal-savings-fill" style={{ width: `${pct}%` }} />
                  {/* Traguardo raggiunto: la barra si accende di verde. */}
                </div>
                <div className="goal-savings-nums">
                  {fmtEuro(current)} / {fmtEuro(g.targetAmount)}
                  {pct < 100 && <span className="goal-savings-left"> · mancano {fmtEuro(Math.max(0, g.targetAmount - current))}</span>}
                  {pct >= 100 && <span className="goal-savings-done"> · 🎉 raggiunto</span>}
                  {history.length >= 2 && <Sparkline values={history} className="goal-sparkline" width={64} height={20} />}
                </div>
                {projectionLabel && <div className="goal-savings-projection">{projectionLabel}</div>}
              </div>
            </div>
          );
        })}
        {adding && (
          <div className="goal-add-row">
            <input
              className="goal-add"
              type="text"
              placeholder="Cosa stai mettendo da parte…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
            />
            <input
              className="goal-add-target"
              type="number"
              min="1"
              placeholder="€ obiettivo"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button type="button" className="goal-savings-toggle active" onClick={submit} disabled={submitting} title="Aggiungi">
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
