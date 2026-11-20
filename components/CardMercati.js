"use client";

import { useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { IconTrendUp } from "./icons";
import Ico from "./Ico";
import { APP } from "@/lib/app";

function fmtPrice(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtRange(low, high) {
  if (low == null || high == null) return null;
  return `${fmtPrice(low)} – ${fmtPrice(high)}`;
}

// Solo informativa, indipendente dal patrimonio personale (quello resta
// nel Polso finanziario) — un elenco di simboli che segui, aggiornato ogni
// 5 minuti: i prezzi non servono al secondo, e la chiave gratuita ha un
// limite di chiamate giornaliero da rispettare. Il riepilogo scritto parte
// solo dal pulsante (Parte 6): mai una chiamata al modello da sola.
export default function CardMercati({ active }) {
  const [configured, setConfigured] = useState(true);
  const [items, setItems] = useState([]);
  const [erroreTogli, setError] = useState(null);
  const [daTogliere, setDaTogliere] = useState(null);   // il simbolo per cui si aspetta il secondo tocco di conferma
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [label, setLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState(null);
  const [summarizing, setSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  // Posizione reale (quanto ne possiedi, a che prezzo) — a scomparsa per
  // riga, non un campo sempre visibile: molti seguono un titolo solo per
  // il prezzo, senza possederlo.
  const [editingPosition, setEditingPosition] = useState(null); // symbol o null
  const [posQuantity, setPosQuantity] = useState("");
  const [posAvgCost, setPosAvgCost] = useState("");
  const [savingPosition, setSavingPosition] = useState(false);
  const [posError, setPosError] = useState(null);

  useAutoRefresh(load, 300000, active);

  async function load() {
    try {
      const data = await cachedFetch("/api/markets", { ttlMs: 300000 });
      setConfigured(data.configured);
      setUnavailable(Boolean(data.unavailable));
      // Un giro fallito per un limite temporaneo della fonte dati non deve
      // cancellare l'ultimo prezzo vero mostrato — resta quello, con solo
      // un avviso, invece di sparire e tornare "simbolo non trovato".
      if (!data.unavailable) setItems(data.items || []);
    } catch {
      // silenzioso: cachedFetch scarta già un errore di rete o un corpo
      // non valido, resta solo il caso "il giro attuale è fallito" — i
      // dati mostrati restano quelli dell'ultimo giro buono.
    } finally {
      // Anche su un giro fallito (vedi CardSport per lo stesso bug) — senza,
      // un solo errore lasciava la scheda a caricare per sempre.
      setLoading(false);
    }
  }

  async function handleAdd(e) {
    e.preventDefault();
    const trimmed = symbol.trim().toUpperCase();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/markets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: trimmed, label: label.trim() }),
      });
      if (res.ok) {
        setSymbol("");
        setLabel("");
        setAdding(false);
        setSummary(null);
        // notifyCapture() PRIMA di load(): svuota la cache di lettura così
        // il giro che segue legge il simbolo appena aggiunto invece di una
        // risposta di poco prima ancora buona per i prossimi minuti.
        notifyCapture();
        await load();
      }
    } finally {
      setSubmitting(false);
    }
  }

  // Due tocchi invece di una finestra di conferma del browser (che su telefono e nei browser integrati può essere bloccata e non fare niente):
  // il primo tocco chiede "Togli?", il secondo toglie; dopo 3 secondi il primo si annulla da solo.
  async function handleRemove(sym) {
    if (daTogliere !== sym) {
      setDaTogliere(sym);
      setTimeout(() => setDaTogliere((x) => (x === sym ? null : x)), 3000);
      return;
    }
    setDaTogliere(null);
    const res = await fetch(`/api/markets/${encodeURIComponent(sym)}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) {
      setError("Non sono riuscito a rimuoverlo — riprova.");
      setTimeout(() => setError(null), 4000);
      return;
    }
    setSummary(null);
    notifyCapture();
    await load();
  }

  function openPositionEdit(it) {
    setEditingPosition(it.symbol);
    setPosQuantity(it.quantity != null ? String(it.quantity) : "");
    setPosAvgCost(it.avgCost != null ? String(it.avgCost) : "");
    setPosError(null);
  }

  async function handleSavePosition(symbol) {
    setSavingPosition(true);
    setPosError(null);
    try {
      const q = parseFloat(posQuantity);
      const c = parseFloat(posAvgCost);
      const res = await fetch(`/api/markets/${encodeURIComponent(symbol)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: Number.isFinite(q) && q > 0 ? q : null,
          avgCost: Number.isFinite(c) && c > 0 ? c : null,
        }),
      });
      if (!res.ok) {
        setPosError("Salvataggio fallito — riprova");
        return;
      }
      setEditingPosition(null);
      notifyCapture();
      await load();
    } finally {
      setSavingPosition(false);
    }
  }

  async function handleSummarize() {
    setSummarizing(true);
    setSummaryError(null);
    setSummary(null);
    try {
      const res = await fetch("/api/markets/summary", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "richiesta fallita");
      setSummary(data.summary);
    } catch (e) {
      setSummaryError(e.message);
    } finally {
      setSummarizing(false);
    }
  }

  return (
    <div className="card c12" id="card-mercati">
      <div className="card-head">
        <h3 className="card-title"><IconTrendUp />Mercati</h3>
        <div style={{ display: "flex", gap: "6px" }}>
          {configured && items.length > 0 && (
            <button className="refresh-btn" onClick={handleSummarize} disabled={summarizing} type="button">
              {summarizing ? "Scrivo…" : <><Ico name="sparkles" emoji="✨" /> Riepilogo di {APP.nome}</>}
            </button>
          )}
          <button className="refresh-btn" onClick={() => setAdding((a) => !a)} type="button">
            {adding ? "annulla" : "+ nuovo"}
          </button>
        </div>
      </div>

      {!configured && (
        <span className="dim" style={{ fontSize: "12px" }}>
          Richiede TWELVE_DATA_API_KEY in .env.local (gratuita su twelvedata.com)
        </span>
      )}

      {configured && !loading && items.length === 0 && !unavailable && (
        <span className="dim" style={{ fontSize: "12px" }}>Nessun simbolo seguito ancora</span>
      )}

      {unavailable && (
        <span className="dim" style={{ fontSize: "12px" }}>
          Dati momentaneamente non disponibili (limite della fonte gratuita) — riprovo tra poco
        </span>
      )}

      {summaryError && <div style={{ color: "var(--red)", fontSize: "12px", marginTop: "6px" }}>{summaryError}</div>}
      {summary && <div className="market-summary">{summary}</div>}

      {erroreTogli && <p className="dim" role="alert" style={{ fontSize: "12.5px", margin: "0 0 6px" }}>{erroreTogli}</p>}
      <div className="market-list">
        {items.map((it) => {
          const up = (it.percentChange ?? 0) >= 0;
          const dayRange = fmtRange(it.dayLow, it.dayHigh);
          const yearRange = fmtRange(it.weekLow52, it.weekHigh52);
          const hasPosition = it.quantity > 0 && it.avgCost > 0 && it.ok !== false && it.price != null;
          const positionValue = hasPosition ? it.quantity * it.price : null;
          const positionCost = hasPosition ? it.quantity * it.avgCost : null;
          const positionGain = hasPosition ? positionValue - positionCost : null;
          const positionGainPct = hasPosition && positionCost > 0 ? (positionGain / positionCost) * 100 : null;
          return (
            <div key={it.symbol}>
              <div className={`market-row${it.ok === false ? "" : up ? " up" : " down"}`}>
                <div className="market-info">
                  <span className="market-symbol">{it.symbol}</span>
                  <span className="market-label">{it.label !== it.symbol ? it.label : it.name || ""}</span>
                </div>
                {it.ok === false ? (
                  <span className="dim" style={{ fontSize: "11px", flex: 1 }}>simbolo non trovato</span>
                ) : (
                  <>
                    <div className="market-ranges">
                      {dayRange && <span>Giornata {dayRange}</span>}
                      {yearRange && <span>52 sett. {yearRange}</span>}
                    </div>
                    <span className={`market-change ${up ? "green" : "red"}`}>
                      {fmtPrice(it.price)}
                      <span className="market-pct">{up ? "▲" : "▼"} {Math.abs(it.percentChange ?? 0).toFixed(2)}%</span>
                    </span>
                  </>
                )}
                <button type="button" className="market-position-btn" onClick={() => openPositionEdit(it)} aria-label="Quanto ne possiedi e a che prezzo" title="Quanto ne possiedi e a che prezzo"><Ico name="chart" emoji="📊" /></button>
                <button type="button" className={`market-remove${daTogliere === it.symbol ? " conferma" : ""}`} onClick={() => handleRemove(it.symbol)} aria-label={daTogliere === it.symbol ? "Tocca di nuovo per rimuovere" : "Rimuovi dalla lista"}>{daTogliere === it.symbol ? "Togli?" : "✕"}</button>
              </div>
              {hasPosition && editingPosition !== it.symbol && (
                <div className="market-position-summary">
                  <span>{it.quantity} × {fmtPrice(it.avgCost)} = {fmtPrice(positionCost)} investiti</span>
                  <span className={positionGain >= 0 ? "green" : "red"}>
                    {positionGain >= 0 ? "▲" : "▼"} {fmtPrice(Math.abs(positionGain))} ({positionGainPct >= 0 ? "+" : ""}{positionGainPct.toFixed(1)}%) · vale {fmtPrice(positionValue)}
                  </span>
                </div>
              )}
              {editingPosition === it.symbol && (
                <div className="market-position-edit">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="quantità"
                    value={posQuantity}
                    onChange={(e) => setPosQuantity(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="prezzo medio di carico"
                    value={posAvgCost}
                    onChange={(e) => setPosAvgCost(e.target.value)}
                  />
                  <button type="button" onClick={() => handleSavePosition(it.symbol)} disabled={savingPosition}>
                    {savingPosition ? "…" : "Salva"}
                  </button>
                  <button type="button" onClick={() => setEditingPosition(null)}>Annulla</button>
                  {posError && <span style={{ color: "var(--red)", fontSize: "11px" }}>{posError}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {adding && (
        <form className="market-form" onSubmit={handleAdd}>
          <input
            type="text"
            placeholder="Simbolo (es. AAPL, BTC/USD)"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            autoFocus
          />
          <input
            type="text"
            placeholder="Etichetta (opzionale)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <button type="submit" disabled={submitting || !symbol.trim()}>{submitting ? "…" : "+"}</button>
        </form>
      )}
    </div>
  );
}
