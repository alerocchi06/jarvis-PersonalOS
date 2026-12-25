"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { notifyCapture, useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import SoldiTesta from "./SoldiTesta";
import { fractionDigits } from "@/lib/money";
import { haFunzione, pcJarvis } from "@/lib/app";
import TitoloGrande from "./TitoloGrande";
import { useIsMobile } from "@/lib/useIsMobile";
import { IconReceipt, IconBarChart, IconHandshake, IconFlag, IconTrendUp, IconPulse, IconDatabase } from "./icons";

// Sotto-schede pesanti di Soldi caricate a richiesta per rendere istantanea l'apertura su iPhone.
const CardObiettivi = dynamic(() => import("./CardObiettivi"), { ssr: false });
const CardSpese = dynamic(() => import("./CardSpese"), { ssr: false });
const CardBanca = dynamic(() => import("./CardBanca"), { ssr: false });
const CardMercati = dynamic(() => import("./CardMercati"), { ssr: false });
const RiepilogoSoldi = dynamic(() => import("./pc/RiepilogoSoldi"), { ssr: false });
const Pc3 = dynamic(() => import("./Pc3"), { ssr: false });

const HISTORY_ROW_LIMIT = 5;

const TYPE_LABEL = { liquidita: "Liquidità", investito: "Investito", debito: "Debiti e crediti", escluso: "Escluso dal totale" };
const TYPE_DOT = { liquidita: "var(--green)", investito: "var(--accent)", debito: "var(--red)", escluso: "var(--text-faint)" };

// Math.round(n) prima arrotondava sempre a intero — un patrimonio di
// 519,50€ diventava "520", i centesimi sparivano senza che si potesse
// più risalire al valore vero (segnalato dall'utente). Fino a 2 decimali,
// ma non forzati: un valore tondo resta "€ 500", non "€ 500,00".
// `target` serve solo per il numero animato in testa (useCountUp): i
// decimali si decidono sul valore finale, non su quello di passaggio,
// altrimenti cambierebbero mentre la cifra sale.
function fmtMoney(n, currency, target = n) {
  const val = Number(n);
  const symbol = currency === "EUR" ? "€" : currency || "€";
  if (!Number.isFinite(val)) return `${symbol} 0`;
  const t = Number(target);
  return `${symbol} ${val.toLocaleString("it-IT", fractionDigits(Number.isFinite(t) ? t : val))}`;
}

// Mese "2026-09" nel nome leggibile ("Settembre 2026") del pannello
// storico sotto — un solo posto dove tradurre la chiave salvata da
// applyExcludedCardDelta (lib/store.js) in qualcosa da leggere.
function monthLabel(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
}

// Sulla casella "Debiti" (type === "debito") si vedono anche le persone
// vere di Debiti e crediti, non solo le voci scritte a mano nell'istantanea
// — prima le due cose restavano scollegate: un saldo con Anna o
// Luigi esisteva solo nella scheda Debiti e crediti, qui restava
// "Nessuna voce" finché non scattava una sincronizzazione a parte. Un
// saldo negativo (l'utente deve) resta debito vero e proprio, uno positivo
// (l'utente deve ricevere) si vede comunque qui — è comunque denaro che
// riguarda il patrimonio, non avrebbe senso nasconderlo perché il segno è
// opposto.
//
// Sulla casella "Escluso dal totale", una carta che si azzera ogni mese
// (applyExcludedCardDelta) porta con sé lo storico dei mesi chiusi — un
// pannello a scomparsa invece di mostrarlo sempre, non serve vederlo ad
// ogni apertura della pagina, solo quando interessa davvero.
function CatBlock({ type, categories }) {
  const [showHistory, setShowHistory] = useState(false);
  const rows = categories.filter((c) => c.type === type);
  const isEmpty = rows.length === 0;
  const totale = rows.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
  // Solo se c'è esattamente una carta "escluso" con storico — stessa
  // regola di applyExcludedCardDelta: con più di una non si saprebbe di
  // quale mostrare il pannello.
  const cardWithHistory = type === "escluso" && rows.length === 1 && rows[0].history?.length > 0 ? rows[0] : null;
  const monthlyAverage = cardWithHistory
    ? cardWithHistory.history.reduce((sum, h) => sum + h.value, 0) / cardWithHistory.history.length
    : null;
  if (isEmpty) return null;
  return (
    <div className="cat-block">
      <h4 className="cat-block-title">{TYPE_LABEL[type]}<span className="cat-block-tot">{type === "debito" ? "− " : ""}{fmtMoney(totale)}</span></h4>
      {rows.map((r, i) => (
        <div className="cat-row" key={`cat-${i}`}>
          <span className="cat-name"><span className="cat-dot" style={{ background: TYPE_DOT[type] }}></span>{r.name}</span>
          <span className={`cat-val${type === "debito" ? " red" : ""}`}>
            {type === "debito" ? "− " : ""}{fmtMoney(Math.abs(r.value), r.currency)}
          </span>
        </div>
      ))}
      {cardWithHistory && (
        <>
          <span
            className="hist-toggle"
            role="button"
            tabIndex={0}
            aria-expanded={showHistory}
            onClick={() => setShowHistory((s) => !s)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowHistory((s) => !s); } }}
          >
            {showHistory ? "Nascondi storico" : "Mostra storico mensile"}
          </span>
          {showHistory && (
            <div className="excluded-card-history">
              <div className="cat-row">
                <span className="cat-name dim">Media mensile (ultimi {cardWithHistory.history.length})</span>
                <span className={`cat-val${monthlyAverage < 0 ? " red" : ""}`}>
                  {monthlyAverage < 0 ? "− " : ""}{fmtMoney(Math.abs(monthlyAverage))}
                </span>
              </div>
              {cardWithHistory.history.map((h) => (
                <div className="cat-row" key={h.month}>
                  <span className="cat-name dim" style={{ textTransform: "capitalize" }}>{monthLabel(h.month)}</span>
                  <span className={`cat-val${h.value < 0 ? " red" : ""}`}>
                    {h.value < 0 ? "− " : ""}{fmtMoney(Math.abs(h.value))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const EMPTY_ROW = () => ({ id: crypto.randomUUID(), name: "", value: "", type: "liquidita" });

// Stessa fonte, stessa regola ferrea del Polso in Home: legge sempre
// l'ultima istantanea. L'aggiornamento parte solo da un gesto tuo — un
// pulsante che legge il foglio, o un salvataggio a mano — mai da solo.
// Le linguette fisse di Soldi (come Corpo): una vista alla volta, sempre visibili in alto. Mercati e Banca solo per i profili che le hanno.
const VISTE_SOLDI = [
  { id: "patrimonio", nome: "Patrimonio" },
  { id: "spese", nome: "Spese" },
  { id: "mercati", nome: "Mercati", funzione: "mercati" },
  { id: "banca", nome: "Banca", funzione: "banca" },
];
const CHIAVE_SOLDI = "jarvis:soldi-tab";

export default function ScreenFinanze({ active }) {
  // sul computer di Jarvis la prima vista è il Riepilogo rifatto da capo (components/pc/RiepilogoSoldi.js)
  const viste = [...(pcJarvis() ? [{ id: "riepilogo", nome: "Riepilogo" }] : []), ...VISTE_SOLDI.filter((v) => !v.funzione || haFunzione(v.funzione))];
  const [vista, setVista] = useState(() => (pcJarvis() ? "riepilogo" : "patrimonio"));
  useEffect(() => {
    try { const s = localStorage.getItem(CHIAVE_SOLDI); if (s && viste.some((v) => v.id === s)) setVista(s); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // nuova struttura (5 dic 2026, uguale al prototipo): Soldi a pagine. null = la pagina principale (spese del mese, ciambella, righe);
  // le righe aprono Spese, Budget, Con le persone, Obiettivi di risparmio, Patrimonio, Mercati e Banca. Ritoccare Soldi riporta qui.
  const s2 = haFunzione("struttura2");
  const [pagina, setPagina] = useState(null);
  const mobile = useIsMobile();
  const pc3 = s2 && mobile === false;   // il computer: elenco a sinistra, dettaglio a destra (components/Pc3.js)
  useEffect(() => {
    if (!s2) return undefined;
    const ritocca = (e) => { if (e.detail === "finanze") setPagina(null); };
    window.addEventListener("jarvis:ritocca", ritocca);
    return () => window.removeEventListener("jarvis:ritocca", ritocca);
  }, [s2]);
  function apriPagina(id) { setPagina(id); if (!pc3) window.scrollTo({ top: 0 }); }
  function apriVista(id) {
    setVista(id);
    try { localStorage.setItem(CHIAVE_SOLDI, id); } catch {}
    window.scrollTo({ top: 0 });
  }
  const [data, setData] = useState({ configured: false, snapshots: [], latest: null, previous: null });
  const [draft, setDraft] = useState([EMPTY_ROW()]);
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState(null);
  const [draftTouched, setDraftTouched] = useState(false);
  const [debts, setDebts] = useState([]);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showDebtForm, setShowDebtForm] = useState(false);
  const [debtPersona, setDebtPersona] = useState("");
  const [debtImporto, setDebtImporto] = useState("");
  const [debtTipo, setDebtTipo] = useState("credito");
  const [savingDebt, setSavingDebt] = useState(false);
  const [debtError, setDebtError] = useState(null);
  const [showHistoryCard, setShowHistoryCard] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);

  // La pagina resta montata: va riletta dopo una spesa o un debito, se no "Modifica" ripartiva dai numeri vecchi e salvando li rimetteva.
  useAutoRefresh(() => {
    load().catch(() => {});
    cachedFetch("/api/debts").then(setDebts).catch(() => {});
  }, 90000, active);

  useEffect(() => {
    // Precompila l'editor con l'ultima istantanea, ma solo finché l'utente
    // non ha già iniziato a modificarla — altrimenti un ricaricamento in
    // background cancellerebbe le modifiche in corso.
    if (draftTouched) return;
    if (data.latest?.categories?.length) {
      setDraft(data.latest.categories.map((c) => ({ id: crypto.randomUUID(), name: c.name, value: String(c.value), type: c.type })));
    }
  }, [data.latest, draftTouched]);

  async function load() {
    const d = await cachedFetch("/api/finance");
    setData(d);
  }

  function updateDraftRow(id, patch) {
    setDraftTouched(true);
    setDraft((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function addDraftRow() {
    setDraftTouched(true);
    setDraft((prev) => [...prev, EMPTY_ROW()]);
  }

  function removeDraftRow(id) {
    setDraftTouched(true);
    setDraft((prev) => prev.filter((r) => r.id !== id));
  }

  // Un gesto esplicito, non un ricalcolo automatico ad ogni salvataggio:
  // porta il saldo di oggi di Debiti e crediti dentro la scheda, poi resta
  // un numero come gli altri finché non premi di nuovo — se nel frattempo
  // il saldo cambia, il patrimonio salvato non si disallinea da solo.
  // Aggiunge un debito o un credito a mano, direttamente da "Dove sono i
  // soldi": stesso conto per persona di Debiti e crediti (un saldo con segno).
  async function handleAddDebt(e) {
    e.preventDefault();
    const persona = debtPersona.trim();
    const importo = Number(String(debtImporto).replace(",", "."));
    if (!persona || !Number.isFinite(importo) || importo <= 0 || savingDebt) return;
    setSavingDebt(true);
    setDebtError(null);
    try {
      const res = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona, importo, tipo: debtTipo }),
      });
      if (!res.ok) throw new Error("richiesta fallita");
      const freshRes = await fetch("/api/debts", { cache: "no-store" });
      if (freshRes.ok) {
        const fresh = await freshRes.json().catch(() => null);
        if (Array.isArray(fresh)) setDebts(fresh);
      }
      notifyCapture();
      setDebtPersona("");
      setDebtImporto("");
      setShowDebtForm(false);
    } catch {
      setDebtError("Non sono riuscito a salvare, riprova.");
    } finally {
      setSavingDebt(false);
    }
  }

  const DEBT_SYNC_NAME = "Crediti/debiti personali";
  function syncPersonalDebts() {
    const total = debts.reduce((sum, d) => sum + d.saldo, 0);
    setDraftTouched(true);
    setDraft((prev) => {
      const withoutSync = prev.filter((r) => r.name !== DEBT_SYNC_NAME);
      if (total === 0) return withoutSync;
      const row = { id: crypto.randomUUID(), name: DEBT_SYNC_NAME, value: String(Math.abs(total)), type: total >= 0 ? "liquidita" : "debito" };
      return [...withoutSync, row];
    });
    // Un saldo netto a zero (un debito e un credito che si pareggiano) non
    // aggiunge nessuna riga — senza dirlo esplicitamente, un pulsante che
    // non sembra fare niente sembra rotto, non "non c'è niente da portare".
    setSyncMessage(
      total === 0
        ? "Saldo netto dei tuoi conti personali: € 0 — niente da aggiungere."
        : `Aggiunto: ${total >= 0 ? "+ " : "− "}€ ${Math.abs(Math.round(total)).toLocaleString("it-IT")}. Ricordati di salvare l'istantanea.`
    );
  }

  async function handleSaveManual() {
    setManualError(null);
    setSyncMessage(null);
    const filled = draft.filter((r) => r.name.trim());
    if (filled.length === 0) {
      setManualError("Aggiungi almeno una voce con un nome");
      return;
    }
    if (filled.some((r) => String(r.value ?? "").trim() === "")) {
      setManualError("Inserisci un importo per ogni voce");
      return;
    }
    const categories = filled.map((r) => ({ name: r.name.trim(), value: Number(String(r.value).replace(",", ".")), type: r.type }));
    if (categories.some((c) => !Number.isFinite(c.value) || c.value < 0)) {
      setManualError("Ogni voce deve avere un importo valido (positivo)");
      return;
    }

    setSavingManual(true);
    try {
      const res = await fetch("/api/finance/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categories }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "salvataggio fallito");
      setDraftTouched(false);
      // notifyCapture() PRIMA di load() (vedi lo stesso ordine in
      // CardMercati.js): svuota la cache di lettura, così load() legge
      // l'istantanea appena salvata invece di una risposta di /api/finance
      // di meno di 3s prima ancora in cache.
      notifyCapture();
      await load();
    } catch (e) {
      setManualError(e.message);
    } finally {
      setSavingManual(false);
    }
  }

  const latest = data.latest;
  const categories = latest?.categories || [];
  const history = data.snapshots.slice().reverse();

  const RIGHE_SOLDI = [
    { id: "spese", nome: "Spese", Icon: IconReceipt, colore: "#d9541e" },
    { id: "budget", nome: "Budget", Icon: IconBarChart, colore: "#3b6fd6" },
    { id: "persone", nome: "Con le persone", Icon: IconHandshake, colore: "#248a3d" },
    { id: "obiettivi", nome: "Obiettivi di risparmio", Icon: IconFlag, colore: "#8a5cd1" },
    { id: "patrimonio", nome: "Patrimonio", Icon: IconTrendUp, colore: "#636366" },
    ...(haFunzione("mercati") ? [{ id: "mercati", nome: "Mercati", Icon: IconPulse, colore: "#0071a4" }] : []),
    ...(haFunzione("banca") ? [{ id: "banca", nome: "Banca", Icon: IconDatabase, colore: "#5e5ce6" }] : []),
  ];
  // con la nuova struttura la "vista" di prima la decide la pagina aperta
  const v = s2 ? (pagina === "patrimonio" ? "patrimonio" : ["spese", "mercati", "banca"].includes(pagina) ? pagina : null) : vista;

  return (
    <section id="screen-finanze" className={`screen${active ? " active" : ""}`}>
      <Pc3 attivo={pc3} indice={pc3 && (
        <div className="corpo-righe soldi2-righe" role="list" aria-label="Le sezioni di Soldi">
          {RIGHE_SOLDI.map((r) => (
            <button key={r.id} type="button" role="listitem" className={`corpo-riga${pagina === r.id ? " scelta" : ""}`} onClick={() => apriPagina(pagina === r.id ? null : r.id)}>
              <span className="corpo-riga-icona" style={{ background: r.colore }} aria-hidden="true"><r.Icon /></span>
              <span className="corpo-riga-testo"><b>{r.nome}</b></span>
              <span className="corpo-riga-freccia" aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      )}>
      {s2 && pagina ? (
        <div className="corpo-pagina-testa">
          <button type="button" className="corpo-indietro" onClick={() => apriPagina(null)}>‹ Soldi</button>
          <h2 className="corpo-pagina-titolo">{RIGHE_SOLDI.find((r) => r.id === pagina)?.nome || ""}</h2>
        </div>
      ) : <TitoloGrande>Soldi</TitoloGrande>}
      {s2 && !pagina && (
        <>
          <SoldiTesta active={active} parte="radice" onPatrimonio={() => apriPagina("patrimonio")} />
          {!pc3 && <div className="corpo-righe soldi2-righe" role="list" aria-label="Le sezioni di Soldi">
            {RIGHE_SOLDI.map((r) => (
              <button key={r.id} type="button" role="listitem" className="corpo-riga" onClick={() => apriPagina(r.id)}>
                <span className="corpo-riga-icona" style={{ background: r.colore }} aria-hidden="true"><r.Icon /></span>
                <span className="corpo-riga-testo"><b>{r.nome}</b></span>
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            ))}
          </div>}
        </>
      )}
      {s2 && ["budget", "persone", "patrimonio"].includes(pagina) && <SoldiTesta active={active} parte={pagina} />}
      {s2 && pagina === "obiettivi" && <div className="grid soldi-grid"><CardObiettivi active={active} /></div>}
      {!s2 && (<>
      <div className="corpo-linguette" role="tablist" aria-label="Viste di Soldi">
        {viste.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={vista === x.id} className={vista === x.id ? "on" : ""} onClick={() => apriVista(x.id)}>{x.nome}</button>
        ))}
      </div>
      {vista === "patrimonio" && <SoldiTesta active={active} parte={pcJarvis() ? "patrimonio" : null} />}
      {vista === "riepilogo" && <RiepilogoSoldi active={active} vai={apriVista} />}
      </>)}
      <div className="grid soldi-grid">
        {v === "spese" && <CardSpese active={active} />}

        {v === "patrimonio" && (<>
        <div className="card c12" id="card-finanze-categorie">
          <div className="card-head">
            <h3 className="card-title">Dove sono i soldi</h3>
            {latest?.note && <span className="card-sub">{latest.note}</span>}
            <button type="button" className="refresh-btn" onClick={() => setShowManual((v) => !v)} aria-expanded={showManual}>
              {showManual ? "Chiudi" : "Modifica"}
            </button>
            <button type="button" className="refresh-btn" onClick={() => setShowDebtForm((v) => !v)} aria-expanded={showDebtForm}>
              {showDebtForm ? "Chiudi" : "+ Debito o credito"}
            </button>
          </div>
          {showDebtForm && (
            <form className="debt-form" onSubmit={handleAddDebt}>
              <input
                type="text"
                list="debt-people"
                placeholder="Persona"
                value={debtPersona}
                onChange={(e) => setDebtPersona(e.target.value)}
                aria-label="Persona"
              />
              <datalist id="debt-people">
                {debts.map((d) => <option key={d.id} value={d.persona} />)}
              </datalist>
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="€"
                value={debtImporto}
                onChange={(e) => setDebtImporto(e.target.value)}
                aria-label="Importo"
              />
              <select value={debtTipo} onChange={(e) => setDebtTipo(e.target.value)} aria-label="Tipo">
                <option value="credito">Mi deve</option>
                <option value="debito">Devo io</option>
              </select>
              <button type="submit" className="refresh-btn" disabled={savingDebt || !debtPersona.trim() || !debtImporto}>
                {savingDebt ? "salvo…" : "Aggiungi"}
              </button>
              <span className="debt-form-hint">Per correggere un errore, aggiungi lo stesso importo con il segno opposto.</span>
              {debtError && <span className="debt-form-error">{debtError}</span>}
            </form>
          )}
          {categories.length === 0 && !(debts || []).some((d) => d.saldo !== 0) && (
            <span className="dim" style={{ fontSize: "13px" }}>Nessuna voce ancora — tocca «Modifica» per aggiungerle.</span>
          )}
          {showManual ? (
            <>
              <span className="card-sub">niente foglio, niente modello — scrivi i valori e salva</span>
              <div className="manual-finance-rows">
                {draft.map((row) => (
                  <div className="manual-finance-row" key={row.id}>
                    <input
                      type="text"
                      placeholder="Nome (es. Conto corrente)"
                      value={row.name}
                      onChange={(e) => updateDraftRow(row.id, { name: e.target.value })}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="€"
                      value={row.value}
                      onChange={(e) => updateDraftRow(row.id, { value: e.target.value })}
                    />
                    <select value={row.type} onChange={(e) => updateDraftRow(row.id, { type: e.target.value })}>
                      <option value="liquidita">Liquidità</option>
                      <option value="investito">Investito</option>
                      <option value="debito">Debito</option>
                      <option value="escluso">Escluso dal totale</option>
                    </select>
                    <button className="manual-finance-remove" onClick={() => removeDraftRow(row.id)} aria-label={row.name ? `Togli «${row.name}»` : "Togli voce"} title="Rimuovi">✕</button>
                  </div>
                ))}
              </div>
              <div className="manual-finance-actions">
                <button className="manual-finance-add" onClick={addDraftRow} type="button">+ Aggiungi voce</button>
                {debts.length > 0 && (
                  <button className="manual-finance-add" onClick={syncPersonalDebts} type="button" title="Porta qui il saldo di oggi da Debiti e crediti">
                    ⇄ Da Debiti e crediti
                  </button>
                )}
                <button className="refresh-btn" onClick={handleSaveManual} disabled={savingManual}>
                  {savingManual ? "salvo…" : "Salva istantanea"}
                </button>
              </div>
              {manualError && <div style={{ color: "var(--red)", fontSize: "12px" }}>{manualError}</div>}
              {syncMessage && <div className="dim" style={{ fontSize: "12px" }}>{syncMessage}</div>}
            </>
          ) : (
            <div className="cat-grid">
              <CatBlock type="liquidita" categories={categories} />
              <CatBlock type="investito" categories={categories} />
              <CatBlock type="debito" categories={categories} />
              {categories.some((c) => c.type === "escluso") && <CatBlock type="escluso" categories={categories} />}
            </div>
          )}
          {history.length > 0 && !showManual && (
            <>
              <span
                className="hist-toggle"
                role="button"
                tabIndex={0}
                aria-expanded={showHistoryCard}
                onClick={() => setShowHistoryCard((v) => !v)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowHistoryCard((v) => !v); } }}
              >
                {showHistoryCard ? "Nascondi lo storico delle istantanee" : "Mostra lo storico delle istantanee"}
              </span>
              {showHistoryCard && (
            <>
              <table className="hist">
                <thead><tr><th>Data</th><th className="num">Patrimonio</th><th className="num">Delta</th></tr></thead>
                <tbody>
                  {(historyExpanded ? history : history.slice(0, HISTORY_ROW_LIMIT)).map((s, i) => {
                    const prev = history[i + 1];
                    const delta = prev ? s.netWorth - prev.netWorth : null;
                    return (
                      <tr key={s.id}>
                        <td>{new Date(s.extractedAt).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                        <td className="num">{fmtMoney(s.netWorth, s.currency)}</td>
                        <td className={`num ${delta === null ? "" : delta >= 0 ? "green" : "red"}`}>
                          {delta === null ? "—" : `${delta >= 0 ? "+" : ""}${Math.round(delta).toLocaleString("it-IT")}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {history.length > HISTORY_ROW_LIMIT && (
                <span
                  className="hist-toggle"
                  role="button"
                  tabIndex={0}
                  aria-expanded={historyExpanded}
                  onClick={() => setHistoryExpanded((e) => !e)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setHistoryExpanded((v) => !v); } }}
                >
                  {historyExpanded ? "Mostra meno" : `Mostra tutto (${history.length})`}
                </span>
              )}
            </>
              )}
            </>
          )}
        </div>

        {!s2 && <CardObiettivi active={active} />}
        </>)}

        {v === "mercati" && haFunzione("mercati") && <CardMercati active={active} />}

        {v === "banca" && haFunzione("banca") && <CardBanca active={active} />}

      </div>
      </Pc3>
    </section>
  );
}
