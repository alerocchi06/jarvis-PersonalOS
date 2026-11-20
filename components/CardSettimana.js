"use client";

import { useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { fractionDigits } from "@/lib/money";
import { MOODS } from "./CardChiudiGiornata";

// "La tua settimana": gli ultimi 7 giorni in cinque numeri, ognuno con
// la differenza rispetto ai 7 giorni prima — non un riepilogo scritto
// dal modello (quello era già stato tolto da Review perché non serviva),
// solo i dati che hai già registrato, messi a fianco. Si legge quando si
// apre Review e poi ogni mezz'ora al massimo: dati che cambiano lentamente.
function Delta({ value, unit = "", invert = false, format = (v) => Math.abs(v) }) {
  if (value == null || value === 0) return <span className="week-delta flat">invariato</span>;
  const good = invert ? value < 0 : value > 0;
  return (
    <span className={`week-delta ${good ? "up" : "down"}`}>
      {value > 0 ? "▲" : "▼"} {format(value)}{unit}
    </span>
  );
}

function money(n) {
  return `€ ${n.toLocaleString("it-IT", fractionDigits(n))}`;
}

export default function CardSettimana({ active }) {
  const [data, setData] = useState(null);

  useAutoRefresh(() => {
    cachedFetch("/api/review/week", { ttlMs: 60000 }).then(setData).catch(() => {});
  }, 30 * 60 * 1000, active);

  const cur = data?.current;
  const prev = data?.previous;
  // Il riepilogo in testo — foglio di condivisione del telefono dove c'è,
  // altrimenti negli appunti (stesso schema della lista della spesa).
  const [shareStatus, setShareStatus] = useState("idle");
  async function shareWeek() {
    if (!cur) return;
    const delta = (a, b, fmt = (v) => v) => (a == null || b == null || a === b ? "" : ` (${a > b ? "+" : "−"}${fmt(Math.abs(Math.round((a - b) * 100) / 100))})`);
    const lines = [
      "📅 La mia settimana",
      `✅ Task chiusi: ${cur.tasksDone}${delta(cur.tasksDone, prev.tasksDone)}`,
      `🔁 Giorni con abitudini: ${cur.habitDays}/7${delta(cur.habitDays, prev.habitDays)}`,
      cur.kcalAvg != null ? `🍽 Kcal al giorno: ${cur.kcalAvg}${delta(cur.kcalAvg, prev.kcalAvg)}` : null,
      `💶 Spesi: ${money(cur.spent)}${delta(cur.spent, prev.spent, money)}`,
      cur.weightLast != null ? `⚖️ Peso: ${cur.weightLast} kg` : null,
      cur.moodAvg != null ? `${MOODS[Math.min(4, Math.max(0, Math.round(cur.moodAvg) - 1))].emoji} Umore medio: ${cur.moodAvg}/5` : null,
    ].filter(Boolean);
    const text = lines.join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareStatus("copied");
      setTimeout(() => setShareStatus("idle"), 1800);
    } catch {}
  }
  const weightDelta = cur?.weightFirst && cur?.weightLast ? Math.round((cur.weightLast - cur.weightFirst) * 10) / 10 : null;

  // Confronto libero (item 56, 68): "un anno fa" è solo un preset di
  // questo stesso confronto — stessa settimana, un anno prima. Oppure due
  // mesi a scelta, scelti dai due <input type="month">.
  const [showCompare, setShowCompare] = useState(false);
  const [compareData, setCompareData] = useState(null);
  const [compareLabel, setCompareLabel] = useState("");
  const [compareLoading, setCompareLoading] = useState(false);
  const [monthA, setMonthA] = useState("");
  const [monthB, setMonthB] = useState("");

  function toDateKey(d) {
    return d.toISOString().slice(0, 10);
  }

  async function runCompare(from1, to1, from2, to2, label) {
    setCompareLoading(true);
    setCompareLabel(label);
    try {
      const params = new URLSearchParams({ from1, to1, from2, to2 });
      const res = await fetch(`/api/review/compare?${params}`);
      if (!res.ok) throw new Error("confronto fallito");
      setCompareData(await res.json());
    } catch {
      setCompareData(null);
    } finally {
      setCompareLoading(false);
    }
  }

  function compareYearAgo() {
    if (!data) return;
    const from2 = new Date(`${data.from}T12:00:00Z`);
    from2.setUTCFullYear(from2.getUTCFullYear() - 1);
    const to2 = new Date(`${data.to}T12:00:00Z`);
    to2.setUTCFullYear(to2.getUTCFullYear() - 1);
    runCompare(data.from, data.to, toDateKey(from2), toDateKey(to2), "Questa settimana vs un anno fa");
  }

  function monthRange(monthStr) {
    const [y, m] = monthStr.split("-").map(Number);
    const from = new Date(Date.UTC(y, m - 1, 1));
    const to = new Date(Date.UTC(y, m, 0));
    return [toDateKey(from), toDateKey(to)];
  }

  function compareMonths() {
    if (!monthA || !monthB) return;
    const [from1, to1] = monthRange(monthA);
    const [from2, to2] = monthRange(monthB);
    const fmt = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
    runCompare(from1, to1, from2, to2, `${fmt(monthA)} vs ${fmt(monthB)}`);
  }

  return (
    <div className="card c12" id="card-settimana">
      <div className="card-head">
        <h3 className="card-title">La tua settimana</h3>
        {data && (
          <button type="button" className="refresh-btn" onClick={shareWeek}>{shareStatus === "copied" ? "Copiata ✓" : "↗ Condividi"}</button>
        )}
      </div>
      {!data && <span className="dim" style={{ fontSize: "12px" }}>Sto contando…</span>}
      {data && <span className="dim" style={{ fontSize: "11px", marginTop: "-6px" }}>Ultimi 7 giorni · le frecce confrontano con i 7 giorni prima</span>}
      {data && (
        <div className="week-grid">
          <div className="week-stat">
            <span className="week-num">{cur.tasksDone}</span>
            <span className="week-label">task chiusi</span>
            <Delta value={cur.tasksDone - prev.tasksDone} />
          </div>
          <div className="week-stat">
            <span className="week-num">{cur.habitDays}<span className="week-of">/7</span></span>
            <span className="week-label">giorni con abitudini</span>
            {cur.days && (
              <span className="week-dots" aria-hidden="true">
                {cur.days.map((d) => <span key={d.date} className={`week-dot${d.done ? " on" : ""}`} title={d.date} />)}
              </span>
            )}
            <Delta value={cur.habitDays - prev.habitDays} />
          </div>
          <div className="week-stat">
            <span className="week-num">{cur.kcalAvg ?? "—"}</span>
            <span className="week-label">kcal al giorno{cur.kcalDays ? ` · su ${cur.kcalDays} ${cur.kcalDays === 1 ? "giorno registrato" : "giorni registrati"}` : ""}</span>
            {cur.kcalAvg != null && prev.kcalAvg != null ? <Delta value={cur.kcalAvg - prev.kcalAvg} invert /> : <span className="week-delta flat">—</span>}
          </div>
          <div className="week-stat">
            <span className="week-num">{money(cur.spent)}</span>
            <span className="week-label">spesi</span>
            <Delta value={Math.round((cur.spent - prev.spent) * 100) / 100} invert format={(v) => money(Math.abs(v))} />
          </div>
          <div className="week-stat">
            <span className="week-num">{cur.moodAvg != null ? MOODS[Math.min(4, Math.max(0, Math.round(cur.moodAvg) - 1))].emoji : "—"}</span>
            <span className="week-label">umore{cur.moodDays ? ` · ${cur.moodDays} gg` : ""}</span>
            {cur.moodAvg != null && prev.moodAvg != null ? <Delta value={Math.round((cur.moodAvg - prev.moodAvg) * 10) / 10} format={(v) => Math.abs(v).toFixed(1)} /> : <span className="week-delta flat">—</span>}
          </div>
          <div className="week-stat">
            <span className="week-num">{cur.weightLast != null ? `${cur.weightLast} kg` : "—"}</span>
            <span className="week-label">peso</span>
            {weightDelta != null ? <Delta value={weightDelta} unit=" kg" invert format={(v) => Math.abs(v).toFixed(1)} /> : <span className="week-delta flat">—</span>}
          </div>
        </div>
      )}
      {data && (
        <div className="week-compare">
          <button type="button" className="week-compare-toggle" onClick={() => setShowCompare((v) => !v)}>
            {showCompare ? "▾" : "▸"} Confronta con un altro periodo
          </button>
          {showCompare && (
            <div className="week-compare-body">
              <button type="button" className="week-compare-preset" onClick={compareYearAgo}>📅 Questa settimana vs un anno fa</button>
              <div className="week-compare-months">
                <input type="month" value={monthA} onChange={(e) => setMonthA(e.target.value)} className="week-compare-input" />
                <span className="dim">vs</span>
                <input type="month" value={monthB} onChange={(e) => setMonthB(e.target.value)} className="week-compare-input" />
                <button type="button" className="week-compare-preset" onClick={compareMonths} disabled={!monthA || !monthB}>Confronta</button>
              </div>
              {compareLoading && <span className="dim" style={{ fontSize: "12px" }}>Sto confrontando…</span>}
              {compareData && !compareLoading && (
                <div className="week-compare-result">
                  <span className="dim" style={{ fontSize: "11px" }}>{compareLabel}</span>
                  <div className="week-grid">
                    <div className="week-stat">
                      <span className="week-num">{compareData.a.tasksDone}</span>
                      <span className="week-label">task chiusi</span>
                      <Delta value={compareData.a.tasksDone - compareData.b.tasksDone} />
                    </div>
                    <div className="week-stat">
                      <span className="week-num">{compareData.a.habitDays}<span className="week-of">/7</span></span>
                      <span className="week-label">giorni con abitudini</span>
                      <Delta value={compareData.a.habitDays - compareData.b.habitDays} />
                    </div>
                    <div className="week-stat">
                      <span className="week-num">{compareData.a.kcalAvg ?? "—"}</span>
                      <span className="week-label">kcal al giorno</span>
                      {compareData.a.kcalAvg != null && compareData.b.kcalAvg != null ? <Delta value={compareData.a.kcalAvg - compareData.b.kcalAvg} invert /> : <span className="week-delta flat">—</span>}
                    </div>
                    <div className="week-stat">
                      <span className="week-num">{money(compareData.a.spent)}</span>
                      <span className="week-label">spesi</span>
                      <Delta value={Math.round((compareData.a.spent - compareData.b.spent) * 100) / 100} invert format={(v) => money(Math.abs(v))} />
                    </div>
                    <div className="week-stat">
                      <span className="week-num">{compareData.a.moodAvg != null ? MOODS[Math.min(4, Math.max(0, Math.round(compareData.a.moodAvg) - 1))].emoji : "—"}</span>
                      <span className="week-label">umore</span>
                      {compareData.a.moodAvg != null && compareData.b.moodAvg != null ? <Delta value={Math.round((compareData.a.moodAvg - compareData.b.moodAvg) * 10) / 10} format={(v) => Math.abs(v).toFixed(1)} /> : <span className="week-delta flat">—</span>}
                    </div>
                    <div className="week-stat">
                      <span className="week-num">{compareData.a.weightLast != null ? `${compareData.a.weightLast} kg` : "—"}</span>
                      <span className="week-label">peso</span>
                      {compareData.a.weightLast != null && compareData.b.weightLast != null ? <Delta value={Math.round((compareData.a.weightLast - compareData.b.weightLast) * 10) / 10} unit=" kg" invert format={(v) => Math.abs(v).toFixed(1)} /> : <span className="week-delta flat">—</span>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
