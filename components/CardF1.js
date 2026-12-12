"use client";

import { stagioneFinita } from "@/lib/f1Stagione";
import { getTodayKey } from "@/lib/date";
import { useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { IconFlag } from "./icons";
import { statoSessioni, perGiorno } from "@/lib/f1Weekend";
import { avvisaNonSalvato } from "@/lib/avviso";

// Né jolpica-f1 né TheSportsDB hanno gli stemmi delle scuderie (quest'ultima
// conosce "Scuderia Ferrari" come squadra ma senza badge caricato) — presi
// invece dagli articoli Wikipedia di ognuna (voci correnti per la stagione
// 2026, verificate una per una che carichino davvero). Il colore ufficiale
// della livrea resta come sfondo dietro al logo: alcuni loghi hanno testo
// scuro o trasparenza, invisibili sul fondo scuro dell'app senza un
// contrasto dietro.
const TEAM_COLORS = {
  mercedes: "#27F4D2",
  ferrari: "#E8002D",
  mclaren: "#FF8000",
  red_bull: "#3671C6",
  rb: "#6692FF",
  alpine: "#00A1E8",
  haas: "#B6BABD",
  audi: "#00202B",
  williams: "#1868DB",
  aston_martin: "#00665E",
  cadillac: "#8B2E3C",
};

const TEAM_LOGOS = {
  ferrari: "https://thumb.wikimedia.org/wikipedia/en/thumb/d/df/Scuderia_Ferrari_HP_logo_24.svg/330px-Scuderia_Ferrari_HP_logo_24.svg.png",
  mercedes: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Mercedes-AMG_Petronas_F1_Team_logo_(2026).svg/330px-Mercedes-AMG_Petronas_F1_Team_logo_(2026).svg.png",
  mclaren: "https://upload.wikimedia.org/wikipedia/en/0/03/McLarenF1Team.png",
  red_bull: "https://thumb.wikimedia.org/wikipedia/en/thumb/f/fa/Red_Bull_Racing_Logo_2026.svg/330px-Red_Bull_Racing_Logo_2026.svg.png",
  rb: "https://thumb.wikimedia.org/wikipedia/en/thumb/2/2b/VCARB_F1_logo.svg/330px-VCARB_F1_logo.svg.png",
  alpine: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/BWT_Alpine_F1_Team_Logo.png/330px-BWT_Alpine_F1_Team_Logo.png",
  haas: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/TGR_Haas_F1_Team_Logo_(2026).svg/330px-TGR_Haas_F1_Team_Logo_(2026).svg.png",
  audi: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Audif1.com_logo17_(cropped).svg/330px-Audif1.com_logo17_(cropped).svg.png",
  williams: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Atlassian_Williams_F1_Team_logo.svg/330px-Atlassian_Williams_F1_Team_logo.svg.png",
  aston_martin: "https://thumb.wikimedia.org/wikipedia/en/thumb/1/15/Aston_Martin_Aramco_2024_logo.png/330px-Aston_Martin_Aramco_2024_logo.png",
  cadillac: "https://thumb.wikimedia.org/wikipedia/en/thumb/b/bc/Cadillac_Formula_1_Team_Logo_(2025).svg/330px-Cadillac_Formula_1_Team_Logo_(2025).svg.png",
};

function fmtDate(dateStr, timeStr) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T${timeStr || "00:00:00Z"}`);
  const day = d.toLocaleDateString("it-IT", { day: "2-digit", month: "short" });
  const time = timeStr ? d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "";
  return time ? `${day} · ${time}` : day;
}

// Stessa idea di relativeDay in CardSport.js.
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

const ora = (iso) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const giornoCorto = (k) => new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
function fraQuando(iso) {
  const min = Math.round((Date.parse(iso) - Date.now()) / 60000);
  if (min <= 0) return "in corso";
  if (min < 60) return `tra ${min} min`;
  if (min < 24 * 60) return `tra ${Math.round(min / 60)} h`;
  const g = Math.round(min / 1440);
  return `tra ${g} ${g === 1 ? "giorno" : "giorni"}`;   // era "tra 1 giorni"
}

// Solo informativa, come Sport/Mercati — il calendario/la classifica
// della scuderia che segui, non un tracciamento di uno sport che pratichi
// tu. Il calendario di F1 non cambia da un minuto all'altro: un giro
// ogni mezz'ora basta, come Sport.
export default function CardF1({ active }) {
  const [team, setTeam] = useState(null);
  const [next, setNext] = useState(null);
  const [last, setLast] = useState(null);
  const [teamStanding, setTeamStanding] = useState(null);
  const [teamDrivers, setTeamDrivers] = useState([]);
  const [constructorStandings, setConstructorStandings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);

  useAutoRefresh(load, 1800000, active);

  async function load() {
    try {
      const data = await cachedFetch("/api/f1", { ttlMs: 1800000 });
      setTeam(data.team);
      setNext(data.next);
      setLast(data.last);
      setTeamStanding(data.teamStanding);
      setTeamDrivers(data.teamDrivers || []);
      setConstructorStandings(data.constructorStandings || []);
    } catch {
      // silenzioso, come Sport/Mercati: i dati dell'ultimo giro buono restano.
    } finally {
      setLoading(false);
    }
  }

  async function runSearch(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/f1/search?q=${encodeURIComponent(q)}`);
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
      const res = await fetch("/api/f1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: t.constructorId, name: t.name }),
      });
      if (!res.ok) {
        avvisaNonSalvato("la scuderia");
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
    const res = await fetch("/api/f1", { method: "DELETE" });
    if (!res.ok) {
      avvisaNonSalvato("la rimozione della scuderia");
      return;
    }
    setChanging(true);
    notifyCapture();
    await load();
  }

  const showPicker = !loading && (!team || changing);

  return (
    <div className="card c4" id="card-f1">
      <div className="card-head">
        <h3 className="card-title"><IconFlag />F1</h3>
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
              placeholder="Cerca una scuderia…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus={changing}   /* solo dopo "cambia": all'apertura della Home rubava il cursore (e sul telefono la tastiera) */
            />
            <button type="submit" disabled={searching || !query.trim()}>{searching ? "…" : "Cerca"}</button>
          </form>
          {results && results.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessuna scuderia trovata</span>}
          {results && results.length > 0 && (
            <div className="sport-results">
              {results.map((t) => (
                <div
                  className="sport-result-row"
                  key={t.constructorId}
                  role="button"
                  tabIndex={0}
                  onClick={() => pickTeam(t)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickTeam(t); } }}
                >
                  <span>{t.name}</span>
                  <span className="dim" style={{ fontSize: "11px" }}>{t.position}ª in classifica</span>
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

      {!showPicker && team && (() => {
        const color = TEAM_COLORS[team.id] || "#6b6b66";
        const leader = constructorStandings[0] || null;
        const gap = teamStanding && leader && leader.constructorId !== team.id ? leader.points - teamStanding.points : 0;
        const sess = statoSessioni(next?.sessioni || [], Date.now());
        const giorni = perGiorno(sess);
        const prossima = sess.find((x) => x.stato === "prossima") || null;
        const finita = stagioneFinita({ next, last }, getTodayKey());
        return (
          <div className="f1v" style={{ "--f1": color }}>
            <div className="f1v-testa">
              {TEAM_LOGOS[team.id] && <span className="f1v-logo" style={{ background: color }}><img src={TEAM_LOGOS[team.id]} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.parentElement.style.display = "none"; }} /></span>}
              <div className="f1v-team">
                <b>{team.name}</b>
                {teamDrivers.length > 0 && <span>{teamDrivers.map((d) => d.name.split(" ").pop()).join(" · ")}</span>}
              </div>
              {teamStanding && (
                <div className="f1v-pos" aria-label={`${teamStanding.position}º in classifica, ${teamStanding.points} punti`}>
                  <b>{teamStanding.position}ª</b>
                  <span>{teamStanding.points} pt{gap > 0 ? ` · −${gap}` : ""}</span>
                </div>
              )}
            </div>

            {next ? (
              <div className="f1v-weekend">
                <div className="f1v-titolo">
                  <h4>{next.name}</h4>
                  {next.circuit && <p>{next.circuit}</p>}
                </div>
                {prossima && <p className="f1v-prossima"><span>Adesso tocca a</span> <b>{prossima.nome}</b> <em>{fraQuando(prossima.quando)}</em></p>}
                {giorni.length > 0 ? (
                  <div className="f1v-giorni" style={{ gridTemplateColumns: `repeat(${giorni.length}, minmax(0, 1fr))` }}>
                    {giorni.map((g) => (
                      <div className="f1v-giorno" key={g.giorno}>
                        <h5>{giornoCorto(g.giorno)}</h5>
                        <ul>
                          {g.sessioni.map((x) => (
                            <li key={x.chiave} className={`${x.stato}${x.chiave === "Race" ? " gara" : ""}`}>
                              <span className="f1v-ora">{ora(x.quando)}</span>
                              <span className="f1v-nome">{x.nome}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="f1v-prossima"><span>Gara</span> <b>{fmtDate(next.date, next.time)}</b> <em>{relativeDay(next.date)}</em></p>
                )}
              </div>
            ) : finita && leader ? (
              <div className="f1v-finita">
                <span className="f1v-finita-et">Campionato finito</span>
                <h4>{leader.name} vince il titolo costruttori</h4>
                {teamStanding && <p>{team.name} chiude al {teamStanding.position}º posto con {teamStanding.points} punti{gap > 0 ? `, ${gap} dal primo` : ""}.</p>}
              </div>
            ) : <p className="f1v-vuoto">Nessuna gara in programma.</p>}

            {constructorStandings.length > 0 && (
              <details className="f1v-classifica" open={finita || undefined}>
                <summary>{finita ? "Classifica finale" : "Classifica costruttori"}</summary>
                <ol>
                  {constructorStandings.map((c) => (
                    <li key={c.constructorId} className={c.constructorId === team.id ? "mia" : ""}>
                      <span className="f1v-p">{c.position}</span>
                      <i style={{ background: TEAM_COLORS[c.constructorId] || "var(--text-faint)" }} aria-hidden="true" />
                      <span className="f1v-n">{c.name}</span>
                      <span className="f1v-pt">{c.points}</span>
                    </li>
                  ))}
                </ol>
              </details>
            )}

            {last && last.podium.length > 0 && (
              <p className="f1v-ultima">Ultima gara, {last.name}: {last.podium.map((p, i) => <span key={p.position}>{i > 0 ? ", " : ""}{i === 0 ? <b>{p.driver.split(" ").pop()}</b> : p.driver.split(" ").pop()}</span>)}</p>
            )}

            <button type="button" className="f1v-rimuovi" onClick={handleRemoveTeam}>Rimuovi scuderia</button>
          </div>
        );
      })()}
    </div>
  );
}
