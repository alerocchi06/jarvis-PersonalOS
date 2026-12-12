"use client";

import { useEffect, useState } from "react";
import { AGENTS } from "@/lib/agents";
import { getPrivacyMode, PRIVACY_MODE_EVENT } from "@/lib/privacyMode";
import { formatLocal } from "@/lib/date";
import { fra, soloOra } from "@/lib/tempo";

// I due pannelli ai lati dello schermo intero, solo sui monitor larghi:
// a sinistra cosa hanno fatto gli agenti (le ultime risposte), a destra
// "Oggi" in breve (prossimo impegno, task, numeri della giornata). Niente chiamate al modello: leggono
// dati già pronti (/api/agents, /api/calendar, /api/tasks, /api/today-summary), una volta all'apertura e
// dopo ogni risposta (`refreshKey`). Rifatti il 10 nov 2026: schede a misura del contenuto, non colonne vuote.

const PROVIDER = { claude: "Claude", groq: "gratis", gemini: "gratis", classico: "Claude" };

function ago(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "ora";
  if (s < 3600) return `${Math.round(s / 60)} min fa`;
  if (s < 86400) return `${Math.round(s / 3600)} h fa`;
  return `${Math.round(s / 86400)} g fa`;
}

export function DomandeRapideBox({ titolo = "Per adesso", domande = [], onAsk, busy = false, onReadDay = null, onVaiIncarichi = null, onVaiAgenti = null }) {
  const elenco = (domande || []).slice(0, 4);
  return (
    <aside className="jm-side jm-side-left" aria-label="Domande rapide">
      <h3>Domande rapide</h3>
      {titolo && <div className="jm-side-label">{titolo}</div>}
      <div className="jm-rapide">
        {elenco.map((q) => (
          <button key={q} type="button" className="jm-rapida" disabled={busy} onClick={() => onAsk(q)}>
            {q}
          </button>
        ))}
      </div>
      {(onReadDay || onVaiIncarichi || onVaiAgenti) && (
        <div className="jm-rapide-azioni">
          {onReadDay && <button type="button" className="jm-rapida jm-rapida-go" disabled={busy} onClick={onReadDay}>🌅 Leggimi la giornata</button>}
          {onVaiIncarichi && <button type="button" className="jm-rapida" disabled={busy} onClick={onVaiIncarichi}>📋 Incarichi in corso</button>}
          {onVaiAgenti && <button type="button" className="jm-rapida" disabled={busy} onClick={onVaiAgenti}>🧠 Cosa fanno gli agenti</button>}
        </div>
      )}
    </aside>
  );
}

export function RegistroLive({ data }) {
  const righe = (data?.recent || []).slice(0, 5);
  return (
    <aside className="jm-side jm-side-left" aria-label="Cosa hanno fatto gli agenti">
      <h3>Ultime risposte</h3>
      {!data && <p className="jm-side-dim">…</p>}
      {data?.missing && <p className="jm-side-dim">Il registro non è ancora attivo (migrazione 057).</p>}
      {data && !data.missing && righe.length === 0 && <p className="jm-side-dim">Ancora niente: fai una domanda e comparirà qui.</p>}
      <ul className="jm-reg">
        {righe.map((r, i) => (
          <li key={i} className={r.ok === false ? "fail" : ""}>
            <span className="jm-reg-ico" aria-hidden="true">{AGENTS[r.agent]?.icona || "•"}</span>
            <div className="jm-reg-testo">
              <div className="jm-side-top"><b>{AGENTS[r.agent]?.nome || r.agent}</b><span>{ago(r.createdAt)}</span></div>
              <div className="jm-side-q">{r.question}</div>
              <div className="jm-reg-meta">
                <i>{PROVIDER[r.provider] || r.provider}</i>
                {r.tools.length > 0 && <i>{r.tools.length} {r.tools.length === 1 ? "strumento" : "strumenti"}</i>}
                {r.ok === false && <i className="no">non riuscita</i>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function OggiBox({ refreshKey }) {
  const [events, setEvents] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [sum, setSum] = useState(null);
  const [hide, setHide] = useState(false);

  useEffect(() => {
    setHide(getPrivacyMode());
    const on = () => setHide(getPrivacyMode());
    window.addEventListener(PRIVACY_MODE_EVENT, on);
    return () => window.removeEventListener(PRIVACY_MODE_EVENT, on);
  }, []);

  useEffect(() => {
    let alive = true;
    const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([get("/api/calendar"), get("/api/tasks"), get("/api/today-summary")]).then(([c, t, s]) => {
      if (!alive) return;
      const now = Date.now();
      setEvents(((c && c.events) || []).filter((e) => new Date(e.end || e.start).getTime() >= now).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3));
      const list = Array.isArray(t) ? t : (t && t.tasks) || [];
      setTasks(list.filter((x) => !x.completedAt));
      setSum(s);
    });
    return () => { alive = false; };
  }, [refreshKey]);

  const today = (tasks || []).filter((t) => t.fascia === "oggi" || t.fascia === "in-ritardo");
  const prossimo = events?.[0] || null;
  const altri = (events || []).slice(1);
  return (
    <aside className="jm-side jm-side-right" aria-label="Oggi in breve">
      <h3>Oggi</h3>
      <div className="jm-tile jm-tile-accent">
        <div className="jm-side-label">Prossimo impegno</div>
        {events && !prossimo && <p className="jm-tile-vuoto">Niente in calendario.</p>}
        {prossimo && (
          <>
            <p className="jm-tile-grande">{prossimo.allDay ? "Tutto il giorno" : soloOra(prossimo.start)}</p>
            <p className="jm-tile-testo">{prossimo.title}</p>
            <p className="jm-tile-nota">{fra(prossimo.start)}</p>
          </>
        )}
      </div>
      {altri.length > 0 && (
        <div className="jm-tile">
          <div className="jm-side-label">Dopo</div>
          {altri.map((e, i) => (
            <div key={i} className="jm-side-row"><span>{e.allDay ? "tutto il giorno" : formatLocal(e.start)}</span><span>{e.title}</span></div>
          ))}
        </div>
      )}
      <div className="jm-tile">
        <div className="jm-side-label">Da fare oggi</div>
        <p className="jm-side-big">{tasks ? today.length : "…"}<small> task</small></p>
        {today.slice(0, 2).map((t) => <div key={t.id} className="jm-side-row"><span className="jm-dot-task" aria-hidden="true" /><span>{t.title}</span></div>)}
      </div>
      {sum && (
        <div className="jm-tile">
          <div className="jm-side-label">La giornata</div>
          <div className={`jm-side-grid${hide ? " blur" : ""}`}>
            <div><b>{sum.habitsDone}/{sum.habitsTotal}</b><span>abitudini</span></div>
            <div><b>{sum.kcal}</b><span>kcal</span></div>
            <div><b>€ {sum.spent}</b><span>spesi</span></div>
          </div>
        </div>
      )}
    </aside>
  );
}
