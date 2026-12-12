"use client";

import { useEffect, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { IconTrophy } from "./icons";
import { avvisaNonSalvato } from "@/lib/avviso";

// Stemma trasparente della squadra: sceglie automaticamente la variante chiara (per tema scuro)
// o standard (per tema chiaro), e se un indirizzo fallisce ripiega sull'altro o si nasconde pulito.
function SportCrest({ src, darkSrc }) {
  const [light, setLight] = useState(false);
  const [stage, setStage] = useState(0); // 0 = primario, 1 = riserva, 2 = nascosto
  useEffect(() => {
    const read = () => setLight(document.documentElement.dataset.theme === "light");
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  useEffect(() => { setStage(0); }, [src, darkSrc, light]);
  const primary = light ? (src || darkSrc) : (darkSrc || src);
  const fallback = light ? darkSrc : src;
  const url = stage === 0 ? primary : stage === 1 && fallback && fallback !== primary ? fallback : null;
  if (!url) return null;
  return (
    <img
      className="sport-crest"
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setStage((s) => s + 1)}
    />
  );
}

function fmtDate(dateStr, timeStr) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T${timeStr || "00:00:00"}`);
  const day = d.toLocaleDateString("it-IT", { day: "2-digit", month: "short" });
  const time = timeStr ? d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "";
  return time ? `${day} · ${time}` : day;
}

// "oggi", "domani", "tra 3 giorni": accanto alla data della prossima
// partita, per non dover fare il conto sul calendario. Nessun tetto sui
// giorni (prima spariva oltre i 14) — tra un turno e l'altro, specie con
// una sosta per le nazionali, la prossima partita è spesso più lontana
// di due settimane: il countdown mancava proprio nei casi normali,
// segnalato dall'utente come "non compare".
function relativeDay(dateStr) {
  if (!dateStr) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  const days = Math.round((target - today) / 86400000);
  if (Number.isNaN(days) || days < 0) return "";
  if (days === 0) return "oggi";
  if (days === 1) return "domani";
  return `tra ${days} giorni`;
}

function outcome(ev, teamName) {
  const home = Number(ev.homeScore);
  const away = Number(ev.awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  const teamIsHome = ev.home === teamName;
  const teamScore = teamIsHome ? home : away;
  const otherScore = teamIsHome ? away : home;
  if (teamScore > otherScore) return { label: "Vittoria", cls: "green" };
  if (teamScore < otherScore) return { label: "Sconfitta", cls: "red" };
  return { label: "Pareggio", cls: "" };
}

// Solo informativa, come Mercati — il calendario/risultati della squadra
// che segui, non un tracciamento di uno sport che pratichi tu (quello
// resta in Abitudini/Salute). Vive accanto al Calendario: stesso genere,
// appuntamenti nel tempo. Il calendario sportivo non cambia da un minuto
// all'altro: un giro ogni mezz'ora basta.
export default function CardSport({ active }) {
  const [team, setTeam] = useState(null);
  const [next, setNext] = useState(null);
  const [last, setLast] = useState(null);
  const [table, setTable] = useState([]);
  const [recent, setRecent] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [panel, setPanel] = useState("upcoming"); // null | upcoming | round | table — il calendario è aperto di partenza: la scheda non resta mezza vuota
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const [round, setRound] = useState([]);

  useAutoRefresh(load, 1800000, active);

  async function load() {
    try {
      const data = await cachedFetch("/api/sport", { ttlMs: 1800000 });
      setTeam(data.team);
      setNext(data.next);
      setLast(data.last);
      setRound(data.round || []);
      setTable(data.table || []);
      setRecent(data.recent || []);
      setUpcoming(data.upcoming || []);
    } catch {
      // silenzioso, come CardMercati: i dati dell'ultimo giro buono restano.
    } finally {
      // Anche su un giro fallito: senza, un solo errore (vedi
      // useAutoRefresh) lasciava la scheda a caricare per sempre invece
      // di mostrare quello che sapeva già.
      setLoading(false);
    }
  }

  async function runSearch(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/sport/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setResults([]);
        return;
      }
      const data = await res.json();
      setResults(data.teams || []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function pickTeam(t) {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/sport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: t.id, name: t.name, league: t.league, leagueId: t.leagueId, badge: t.badge }),
      });
      if (!res.ok) {
        avvisaNonSalvato("la squadra");
        return;
      }
      setResults(null);
      setQuery("");
      setChanging(false);
      notifyCapture();
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveTeam() {
    const res = await fetch("/api/sport", { method: "DELETE" });
    if (!res.ok) {
      avvisaNonSalvato("la rimozione della squadra");
      return;
    }
    setChanging(true);
    notifyCapture();
    await load();
  }

  const showPicker = !loading && (!team || changing);
  const lastOutcome = last && team ? outcome(last, team.name) : null;

  return (
    <div className="card c4" id="card-sport">
      <div className="card-head">
        <h3 className="card-title"><IconTrophy />Sport</h3>
        {team && !changing && (
          <span
            className="goal-add-toggle"
            role="button"
            tabIndex={0}
            onClick={() => setChanging(true)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setChanging(true); } }}
          >cambia</span>
        )}
      </div>

      {showPicker && (
        <>
          <form className="sport-search-form" onSubmit={runSearch}>
            <input
              type="text"
              placeholder="Cerca una squadra…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus={changing}   /* solo dopo "cambia": all'apertura della Home rubava il cursore (e sul telefono la tastiera) */
            />
            <button type="submit" disabled={searching || !query.trim()}>{searching ? "…" : "Cerca"}</button>
          </form>
          {results && results.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessuna squadra trovata</span>}
          {results && results.length > 0 && (
            <div className="sport-results">
              {results.map((t) => (
                <div
                  className="sport-result-row"
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => pickTeam(t)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickTeam(t); } }}
                >
                  <span>{t.name}</span>
                  <span className="dim" style={{ fontSize: "11px" }}>{t.league}</span>
                </div>
              ))}
            </div>
          )}
          {team && changing && (
            <span
              className="goal-add-toggle"
              role="button"
              tabIndex={0}
              onClick={() => { setChanging(false); setResults(null); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setChanging(false); setResults(null); } }}
            >annulla</span>
          )}
        </>
      )}

      {!showPicker && team && (
        <>
          {next ? (
            <div className="sport-matchup">
              <div className="sport-side">
                <SportCrest src={next.homeBadge} darkSrc={next.homeBadgeDark} />
                <span className="sport-side-name">{next.home}</span>
              </div>
              <span className="sport-vs-date">
                {fmtDate(next.date, next.time)}
                {relativeDay(next.date) && <span className="sport-vs-rel">{relativeDay(next.date)}</span>}
              </span>
              <div className="sport-side">
                <SportCrest src={next.awayBadge} darkSrc={next.awayBadgeDark} />
                <span className="sport-side-name">{next.away}</span>
              </div>
            </div>
          ) : (
            <div className="sport-team-row">
              <SportCrest src={team.badge} darkSrc={team.badgeDark} />
              <div>
                <div className="sport-team-name">{team.name}</div>
                <span className="dim" style={{ fontSize: "11px" }}>Nessuna partita in programma</span>
              </div>
            </div>
          )}

          {last && (
            <div className="sport-last-row">
              <span>{last.home} {last.homeScore}–{last.awayScore} {last.away}</span>
              {lastOutcome && <span className={`sport-result ${lastOutcome.cls}`}>{lastOutcome.label}</span>}
            </div>
          )}

          {/* Ultime cinque: V verde, N grigio, P rosso — dalla più vecchia
              alla più recente, come si legge una striscia di forma. */}
          {/* Da tre partite in su: con una sola ripeterebbe il risultato
              già scritto qui sopra. */}
          {recent.length >= 3 && (
            <div className="sport-form">
              <span className="sport-form-label">Ultime {recent.length}</span>
              <span className="sport-form-dots">
                {recent.slice().reverse().map((ev) => {
                  const o = outcome(ev, team.name);
                  if (!o) return null;
                  const letter = o.cls === "green" ? "V" : o.cls === "red" ? "P" : "N";
                  return (
                    <span key={ev.id} className={`sport-form-dot ${o.cls === "green" ? "win" : o.cls === "red" ? "loss" : "draw"}`} title={`${ev.home} ${ev.homeScore}–${ev.awayScore} ${ev.away}`}>
                      {letter}
                    </span>
                  );
                })}
              </span>
            </div>
          )}

          {/* Item 45: il calendario delle prossime partite, non solo la
              prossima — upcoming[0] è già "next" sopra, quindi si parte
              dalla seconda per non ripetersi. */}
          {(upcoming.length > 1 || round.length > 0 || table.length > 0) && (
            <div className="sport-tabs-wrap">
              <div className="sport-tabs" role="tablist">
                {upcoming.length > 1 && (
                  <button type="button" role="tab" aria-selected={panel === "upcoming"} className={`sport-tab${panel === "upcoming" ? " active" : ""}`} onClick={() => setPanel((p) => (p === "upcoming" ? null : "upcoming"))}>
                    <span className="sport-tab-title">Calendario</span>
                    <small>prossime {upcoming.length - 1} partite</small>
                  </button>
                )}
                {round.length > 0 && (
                  <button type="button" role="tab" aria-selected={panel === "round"} className={`sport-tab${panel === "round" ? " active" : ""}`} onClick={() => setPanel((p) => (p === "round" ? null : "round"))}>
                    <span className="sport-tab-title">Altre partite</span>
                    <small>{round.length} {next?.round ? `della ${next.round}ª giornata` : "di questa giornata"}</small>
                  </button>
                )}
                {table.length > 0 && (
                  <button type="button" role="tab" aria-selected={panel === "table"} className={`sport-tab${panel === "table" ? " active" : ""}`} onClick={() => setPanel((p) => (p === "table" ? null : "table"))}>
                    <span className="sport-tab-title">Classifica</span>
                    {(() => {
                      const mine = table.find((r) => r.team === team.name);
                      return mine ? <small>{team.name}: {mine.rank}º posto, {mine.points} punti</small> : <small>del campionato</small>;
                    })()}
                  </button>
                )}
              </div>

              {panel === "upcoming" && (
                <div className="sport-round-list">
                  {upcoming.slice(1).map((ev) => (
                    <div className="sport-round-row" key={ev.id}>
                      <span className="sport-round-date">{fmtDate(ev.date, ev.time)}</span>
                      <span className="sport-round-teams">{ev.home} – {ev.away}</span>
                    </div>
                  ))}
                </div>
              )}

              {panel === "round" && (
                <div className="sport-round-list">
                  {round.map((ev) => {
                    const played = ev.homeScore != null && ev.awayScore != null;
                    return (
                      <div className="sport-round-row" key={ev.id}>
                        <span className="sport-round-date">{fmtDate(ev.date, played ? null : ev.time)}</span>
                        <span className="sport-round-teams">
                          {ev.home} {played ? `${ev.homeScore}–${ev.awayScore}` : "–"} {ev.away}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {panel === "table" && (
                <div className="sport-table-rows">
                  {table.map((r) => (
                    <div className={`sport-table-row${r.team === team.name ? " mine" : ""}`} key={r.team}>
                      <span className="sport-table-rank">{r.rank}</span>
                      <span className="sport-table-team">{r.team}</span>
                      <span className="sport-table-num">{r.played}</span>
                      <span className="sport-table-num">{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</span>
                      <span className="sport-table-num sport-table-pts">{r.points}</span>
                    </div>
                  ))}
                  <div className="sport-table-legend">pos · squadra · giocate · diff. reti · punti</div>
                </div>
              )}
            </div>
          )}

          <button type="button" className="sport-remove-link" onClick={handleRemoveTeam}>rimuovi squadra</button>
        </>
      )}
    </div>
  );
}
