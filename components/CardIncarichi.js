"use client";

import { pcJarvis } from "@/lib/app";
import { useEffect, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { IconTarget } from "./icons";
import { APP } from "@/lib/app";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { avvisaNonSalvato } from "@/lib/avviso";
import { togliIncarico } from "@/lib/togliIncarico";

// "Incarichi" — prima viveva solo dentro Impostazioni. Ora è un componente
// a sé (stesso principio delle altre schede di Home: si procura da solo i
// suoi dati, nessuno stato passato dal genitore): su desktop ha una
// pagina sua (ScreenIncarichi.js, raggiunta da una voce nella colonna
// laterale — "grouped": le tre specie tutte visibili insieme, non a
// schede); su telefono resta solo dentro Impostazioni ("grouped" falso,
// il comportamento di sempre), dove non c'è quella voce di navigazione.
const INCARICHI_TABS = ["watch", "research", "action"];

export default function CardIncarichi({ grouped = false, onStats = null }) {
  const [sceltaPc, setSceltaPc] = useState("watch");
  const [profile, setProfile] = useState(null);
  useEffect(() => {
    cachedFetch("/api/profile", { ttlMs: 60000 }).then((d) => setProfile(d.profile)).catch(() => {});
  }, []);

  const [incarichiTab, setIncarichiTab] = useState("watch"); // watch | research | action

  const [watchlistDraft, setWatchlistDraft] = useState("");
  const [savingWatchlistItem, setSavingWatchlistItem] = useState(false);
  // Cosa Jarvis sa già di ogni incarico "tieni d'occhio" — letto a parte
  // (vedi app/api/watchlist), non viaggia con profile.ticketWatchlist.
  const [watchSummaries, setWatchSummaries] = useState({});
  useEffect(() => {
    fetch("/api/watchlist").then((r) => r.json()).then((d) => setWatchSummaries(d.summaries || {})).catch(() => {});
  }, []);

  // Incarichi "cercami": una ricerca una tantum (app/api/assignments),
  // diversi dai "tieni d'occhio" sopra — qui la richiesta si chiude
  // subito con una risposta, non resta a controllare nel tempo.
  const [researchDraft, setResearchDraft] = useState("");
  const [researching, setResearching] = useState(false);
  const [researchList, setResearchList] = useState([]);
  useEffect(() => {
    fetch("/api/assignments?status=done,failed,active")
      .then((r) => r.json())
      .then((d) => setResearchList((d.assignments || []).filter((a) => a.kind === "research")))
      .catch(() => {});
  }, []);

  async function handleRunResearch(e) {
    e.preventDefault();
    const title = researchDraft.trim();
    if (!title || researching) return;
    setResearching(true);
    setResearchDraft("");
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "research", title }),
      });
      const data = await res.json();
      if (!data.assignment) throw new Error("rifiutata");
      setResearchList((prev) => [data.assignment, ...prev]);
    } catch {
      // la richiesta scritta torna nella casella e si dice che non è andata: prima spariva in silenzio
      setResearchDraft((attuale) => attuale || title);
      avvisaNonSalvato("la ricerca");
    } finally {
      setResearching(false);
    }
  }

  async function handleDismissResearch(id) {
    const prima = researchList;
    setResearchList((prev) => prev.filter((a) => a.id !== id));
    togliIncarico(id, () => setResearchList(prima), "la ricerca tolta");
  }

  // Incarichi "azione": per ora solo email — Jarvis scrive la bozza,
  // resta "waiting_approval" finché non premi Manda. Stessa tabella e
  // stessa rotta di "cercami" sopra (app/api/assignments), un kind
  // diverso.
  const [actionTo, setActionTo] = useState("");
  const [actionTitle, setActionTitle] = useState("");
  const [creatingAction, setCreatingAction] = useState(false);
  const [actionList, setActionList] = useState([]);
  const [busyActionIds, setBusyActionIds] = useState(() => new Set());
  useEffect(() => {
    fetch("/api/assignments?status=waiting_approval,done,failed")
      .then((r) => r.json())
      .then((d) => setActionList((d.assignments || []).filter((a) => a.kind === "action")))
      .catch(() => {});
  }, []);

  async function handleCreateAction(e) {
    e.preventDefault();
    const to = actionTo.trim();
    const title = actionTitle.trim();
    if (!to || !title || creatingAction) return;
    setCreatingAction(true);
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "action", to, title }),
      });
      const data = await res.json();
      if (data.assignment) {
        setActionList((prev) => [data.assignment, ...prev]);
        setActionTo("");
        setActionTitle("");
      } else avvisaNonSalvato("la bozza");
    } catch {
      avvisaNonSalvato("la bozza");
    } finally {
      setCreatingAction(false);
    }
  }

  async function handleApproveAction(id) {
    setBusyActionIds((prev) => new Set(prev).add(id));
    try {
      const res = await fetch(`/api/assignments/${id}/approve`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.assignment) setActionList((prev) => prev.map((a) => (a.id === id ? data.assignment : a)));
      else avvisaNonSalvato("l'invio");
    } catch {
      avvisaNonSalvato("l'invio");
    } finally {
      setBusyActionIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleDismissAction(id) {
    const prima = actionList;
    setActionList((prev) => prev.filter((a) => a.id !== id));
    togliIncarico(id, () => setActionList(prima), "l'azione annullata");
  }

  async function handleAddWatchlistItem(e) {
    e.preventDefault();
    const value = watchlistDraft.trim();
    if (!value || savingWatchlistItem || !profile) return;
    if ((profile.ticketWatchlist || []).includes(value)) {
      setWatchlistDraft("");
      return;
    }
    setSavingWatchlistItem(true);
    const next = [...(profile.ticketWatchlist || []), value];
    setProfile((p) => ({ ...p, ticketWatchlist: next }));
    setWatchlistDraft("");
    try {
      // la voce si aggiunge alla lista appena riletta: una voce aggiunta altrove non si perde
      const salvata = await salvaCampoProfilo("ticketWatchlist", (l) => { const lista = Array.isArray(l) ? l : []; return lista.includes(value) ? lista : [...lista, value]; });
      setProfile((p) => ({ ...p, ticketWatchlist: salvata }));
    } catch {
      avvisaNonSalvato("la voce da seguire");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    } finally {
      setSavingWatchlistItem(false);
    }
  }

  async function handleRemoveWatchlistItem(item) {
    if (!profile) return;
    const next = (profile.ticketWatchlist || []).filter((i) => i !== item);
    setProfile((p) => ({ ...p, ticketWatchlist: next }));
    try {
      const salvata = await salvaCampoProfilo("ticketWatchlist", (l) => (Array.isArray(l) ? l : []).filter((i) => i !== item));
      setProfile((p) => ({ ...p, ticketWatchlist: salvata }));
    } catch {
      avvisaNonSalvato("la voce tolta");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  const nOsservati = (profile?.ticketWatchlist || []).length;
  const nInAttesa = actionList.filter((a) => a.status === "waiting_approval").length;
  useEffect(() => {
    if (onStats) onStats({ osservati: nOsservati, inAttesa: nInAttesa, pronto: profile != null });
  }, [onStats, nOsservati, nInAttesa, profile]);

  const watchPane = (
    <div className="settings-incarichi-pane">
      <div className="settings-note">
        <span className="settings-note-body">Scrivi cosa vuoi tenere d'occhio (un biglietto, un prezzo, una notizia). {APP.nome} controlla il web una volta al giorno e ti avvisa solo quando trova qualcosa di vero.</span>
      </div>
      <form className="settings-watchlist-form" onSubmit={handleAddWatchlistItem}>
        <input
          type="text"
          value={watchlistDraft}
          placeholder="es. biglietti Artista Esempio in Italia"
          onChange={(e) => setWatchlistDraft(e.target.value)}
        />
        <button type="submit" disabled={!watchlistDraft.trim() || savingWatchlistItem}>
          {savingWatchlistItem ? "…" : "Aggiungi"}
        </button>
      </form>
      {(profile?.ticketWatchlist || []).length > 0 && (
        <ul className="settings-watchlist-items">
          {profile.ticketWatchlist.map((item) => (
            <li key={item}>
              <div className="settings-watchlist-item-info">
                <span>{item}</span>
                {watchSummaries[item] && <span className="settings-watchlist-item-summary">{watchSummaries[item]}</span>}
              </div>
              <button type="button" onClick={() => handleRemoveWatchlistItem(item)} aria-label={`Togli «${item}» dalla watchlist`} title="Togli dalla watchlist">✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const researchPane = (
    <div className="settings-incarichi-pane">
      <div className="settings-note">
        <span className="settings-note-body">Una ricerca fatta una volta sola sul web. Ti risponde subito con 2-4 opzioni concrete.</span>
      </div>
      <form className="settings-watchlist-form" onSubmit={handleRunResearch}>
        <input
          type="text"
          value={researchDraft}
          placeholder="es. idraulico a Milano"
          onChange={(e) => setResearchDraft(e.target.value)}
          disabled={researching}
        />
        <button type="submit" disabled={!researchDraft.trim() || researching}>
          {researching ? "Cerco…" : "Cerca"}
        </button>
      </form>
      {researchList.length > 0 && (
        <ul className="settings-watchlist-items settings-research-items">
          {researchList.map((a) => (
            <li key={a.id}>
              <div className="settings-watchlist-item-info">
                <span>{a.title}</span>
                {a.status === "done" && a.result && (
                  <span className="settings-watchlist-item-summary settings-research-result">{a.result}</span>
                )}
                {a.status === "failed" && <span className="settings-watchlist-item-summary">Non sono riuscito a trovare nulla di specifico.</span>}
              </div>
              <button type="button" onClick={() => handleDismissResearch(a.id)} aria-label={`Rimuovi ricerca «${a.title}»`} title="Rimuovi">✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const actionPane = (
    <div className="settings-incarichi-pane">
      <div className="settings-note">
        <span className="settings-note-body">Per ora solo email: dici a chi e cosa scrivere, {APP.nome} prepara la bozza. Non parte niente finché non premi "Manda". Utile per disdette e richieste.</span>
      </div>
      <form className="settings-action-form" onSubmit={handleCreateAction}>
        <input
          type="email"
          value={actionTo}
          placeholder="destinatario@esempio.com"
          onChange={(e) => setActionTo(e.target.value)}
          disabled={creatingAction}
        />
        <input
          type="text"
          value={actionTitle}
          placeholder="es. disdici il mio abbonamento"
          onChange={(e) => setActionTitle(e.target.value)}
          disabled={creatingAction}
        />
        <button type="submit" disabled={!actionTo.trim() || !actionTitle.trim() || creatingAction}>
          {creatingAction ? "Scrivo…" : "Scrivi la bozza"}
        </button>
      </form>
      {actionList.length > 0 && (
        <ul className="settings-action-items">
          {actionList.map((a) => (
            <li key={a.id} className={`settings-action-item settings-action-item-${a.status}`}>
              <div className="settings-action-item-head">
                <span className="settings-action-item-to">A: {a.params?.to}</span>
                {a.status === "waiting_approval" && <span className="settings-action-badge">in attesa</span>}
                {a.status === "done" && <span className="settings-action-badge settings-action-badge-done">✓ mandata</span>}
                {a.status === "failed" && <span className="settings-action-badge settings-action-badge-failed">non riuscita</span>}
              </div>
              {a.params?.subject && (
                <div className="settings-action-draft">
                  <span className="settings-action-subject">{a.params.subject}</span>
                  <span className="settings-action-body">{a.params.body}</span>
                </div>
              )}
              {a.status === "waiting_approval" && (
                <div className="settings-action-buttons">
                  <button type="button" className="settings-action-approve" disabled={busyActionIds.has(a.id)} onClick={() => handleApproveAction(a.id)}>
                    {busyActionIds.has(a.id) ? "…" : "Manda"}
                  </button>
                  <button type="button" onClick={() => handleDismissAction(a.id)} disabled={busyActionIds.has(a.id)}>Annulla</button>
                </div>
              )}
              {a.status !== "waiting_approval" && (
                <div className="settings-action-buttons">
                  <button type="button" onClick={() => handleDismissAction(a.id)} aria-label="Rimuovi incarico" title="Rimuovi">✕</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  // "Grouped": le tre specie una sotto l'altra, ognuna con la sua
  // intestazione — una scheda a testa, così ScreenIncarichi.js le mette
  // nella sua griglia come farebbe con tre schede qualunque.
  if (grouped && pcJarvis()) {
    // sul computer di Jarvis un solo riquadro: si sceglie cosa chiedere, e si vede una cosa alla volta (6 dic 2026, sezione rifatta)
    const SCELTE = [["watch", "Tieni d'occhio", watchPane], ["cerca", "Cercami", researchPane], ["azione", "Scrivi un'email", actionPane]];
    return (
      <div className="card c12 incarichi-card incarichi-compositore">
        <h2 className="incarichi-domanda">Cosa faccio per te?</h2>
        <div className="corpo-linguette" role="tablist" aria-label="Tipo di incarico">
          {SCELTE.map(([id, nome]) => <button key={id} type="button" role="tab" aria-selected={sceltaPc === id} className={sceltaPc === id ? "on" : ""} onClick={() => setSceltaPc(id)}>{nome}</button>)}
        </div>
        {SCELTE.find(([id]) => id === sceltaPc)?.[2]}
      </div>
    );
  }

  if (grouped) {
    return (
      <>
        <div className="card c4 incarichi-card">
          <div className="card-head"><h3 className="incarichi-group-title">Tieni d'occhio</h3></div>
          {watchPane}
        </div>
        <div className="card c4 incarichi-card">
          <div className="card-head"><h3 className="incarichi-group-title">Cercami</h3></div>
          {researchPane}
        </div>
        <div className="card c4 incarichi-card">
          <div className="card-head"><h3 className="incarichi-group-title">Fallo, ma chiedimi prima</h3></div>
          {actionPane}
        </div>
      </>
    );
  }

  return (
    <div className="card c12" id="card-settings-incarichi">
      <div className="card-head">
        <h3 className="card-title"><IconTarget className="settings-title-icon" aria-hidden="true" />Incarichi</h3>
        <span className="card-sub settings-incarichi-count">
          {(profile?.ticketWatchlist || []).length} da tenere d'occhio · {actionList.filter((a) => a.status === "waiting_approval").length} in attesa di conferma
        </span>
      </div>
      <div className="settings-note">
        <span className="settings-note-body">Affida qualcosa a {APP.nome} — lui la segue nel tempo e ti dice solo quando c'è davvero qualcosa da sapere, mai per il gusto di ricordartelo.</span>
      </div>
      <div
        className="ios-segmented settings-incarichi-tabs"
        style={{ "--count": INCARICHI_TABS.length, "--index": INCARICHI_TABS.indexOf(incarichiTab) }}
      >
        <div className="ios-segmented-thumb" />
        <button type="button" className={incarichiTab === "watch" ? "active" : ""} onClick={() => setIncarichiTab("watch")}>Tieni d'occhio</button>
        <button type="button" className={incarichiTab === "research" ? "active" : ""} onClick={() => setIncarichiTab("research")}>Cercami</button>
        <button type="button" className={incarichiTab === "action" ? "active" : ""} onClick={() => setIncarichiTab("action")}>Fallo, ma chiedimi prima</button>
      </div>

      {incarichiTab === "watch" && watchPane}
      {incarichiTab === "research" && researchPane}
      {incarichiTab === "action" && actionPane}
    </div>
  );
}
