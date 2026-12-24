"use client";

import { useEffect, useMemo, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getDateKey } from "@/lib/date";
import { soloOra } from "@/lib/tempo";
import { titoloBreve } from "@/lib/titoloBreve";
import { getPrivacyMode } from "@/lib/privacyMode";
import { avvisaNonSalvato } from "@/lib/avviso";
import GrafoMemoria from "./GrafoMemoria";

// I pezzi "da film" della Modalità Jarvis (19 nov 2026): la sequenza d'avvio, le schede che compaiono attorno all'orb con i dati VERI
// di ciò che Jarvis sta leggendo, l'orologio e la memoria a vista. Solo lettura dei dati dell'app: nessuna chiamata al modello.

const leggi = (url) => cachedFetch(url, { ttlMs: 30000 }).catch(() => null);

// ── Avvio ────────────────────────────────────────────────────────────────────────────────────────────
export function HudAvvio({ nome = "Jarvis", onFine }) {
  const righe = useMemo(() => [`${nome.toUpperCase()} · AVVIO`, "Agenti collegati", "Dati sincronizzati", "Pronto"], [nome]);
  const [n, setN] = useState(0);
  useEffect(() => {
    let ridotto = false;
    try { ridotto = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch {}
    if (ridotto) { onFine?.(); return undefined; }
    const t = setInterval(() => setN((x) => x + 1), 380);
    const f = setTimeout(() => onFine?.(), righe.length * 380 + 500);
    return () => { clearInterval(t); clearTimeout(f); };
  }, []);
  return (
    <div className="hud-avvio" aria-hidden="true" onClick={onFine}>
      <div className="hud-avvio-anello"><i /><i /><i /></div>
      <ul>{righe.slice(0, n).map((r, i) => <li key={i} className={i === righe.length - 1 ? "ok" : ""}>{r}</li>)}</ul>
    </div>
  );
}

// ── Orologio ─────────────────────────────────────────────────────────────────────────────────────────
export function HudOrologio() {
  const [ora, setOra] = useState(null);
  useEffect(() => { setOra(new Date()); const t = setInterval(() => setOra(new Date()), 15000); return () => clearInterval(t); }, []);
  if (!ora) return null;
  const f = (o) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", ...o }).format(ora);
  return <div className="hud-orologio" aria-hidden="true"><b>{f({ hour: "2-digit", minute: "2-digit" })}</b><span>{f({ weekday: "long", day: "numeric", month: "long" })}</span></div>;
}

// ── Schede ───────────────────────────────────────────────────────────────────────────────────────────
// strumenti → quale scheda mostrare. Più strumenti dello stesso gruppo = una scheda sola.
const GRUPPO = {
  task_aperti: "task", task_completati: "task", proponi_completamento: "task",
  calendario: "agenda", oggi: "agenda",
  pasti_oggi: "pasti", proponi_registrazione: "pasti",
  abitudini_andamento: "acqua", salute: "acqua",
};
export function gruppiDa(strumenti) {
  const out = [];
  for (const s of strumenti || []) { const g = GRUPPO[s]; if (g && !out.includes(g)) out.push(g); }
  return out.slice(0, 3);
}

function useDato(gruppo, chiave) {
  const [d, setD] = useState(undefined);
  useEffect(() => {
    let vivo = true;
    (async () => {
      if (gruppo === "task") { const r = await leggi("/api/tasks"); const l = Array.isArray(r) ? r : r?.tasks || []; if (vivo) setD(l.filter((t) => !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo")).slice(0, 4).map((t) => ({ t: titoloBreve(t.title), r: t.fascia === "in-ritardo" })).concat([])); }
      else if (gruppo === "agenda") { const r = await leggi("/api/calendar"); const oggi = getTodayKey(); const l = (r?.events || []).filter((e) => e?.start && getDateKey(new Date(e.start)) === oggi && new Date(e.end || e.start).getTime() >= Date.now() - 3600000).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 4); if (vivo) setD(l.map((e) => ({ t: titoloBreve(e.title), o: e.allDay ? "Oggi" : soloOra(e.start) }))); }
      else if (gruppo === "pasti") { const [n, p] = await Promise.all([leggi("/api/nutrition"), leggi("/api/profile?light=1")]); const kcal = Math.round((n?.meals || []).reduce((s, m) => s + (Number(m.calories) || 0), 0)); if (vivo) setD({ kcal, obiettivo: p?.profile?.calorieGoal || null, pasti: (n?.meals || []).length }); }
      else if (gruppo === "acqua") { const [h, p] = await Promise.all([leggi("/api/habits"), leggi("/api/profile?light=1")]); const def = (p?.profile?.habits || []).find((x) => x.id === "acqua" && x.type === "counter"); if (vivo) setD(def ? { valore: h?.habits?.acqua || 0, obiettivo: def.goal } : null); }
    })();
    return () => { vivo = false; };
  }, [gruppo, chiave]);
  return d;
}

const TITOLI = { task: "Da fare oggi", agenda: "Agenda", pasti: "Calorie di oggi", acqua: "Acqua" };

function Scheda({ gruppo, indice, chiave, onChiudi }) {
  const d = useDato(gruppo, chiave);
  const lato = indice % 2 === 0 ? "sx" : "dx";
  const riga = Math.floor(indice / 2);
  return (
    <div className={`hud-scheda ${lato}`} style={{ "--riga": riga, animationDelay: `${indice * 140}ms` }} role="group" aria-label={TITOLI[gruppo]}>
      <button type="button" className="hud-x" onClick={onChiudi} aria-label="Chiudi la scheda">✕</button>
      <span className="hud-titolo">{TITOLI[gruppo]}</span>
      {d === undefined && <span className="hud-attesa">…</span>}
      {gruppo === "task" && Array.isArray(d) && (d.length ? <ul>{d.map((x, i) => <li key={i} className={x.r ? "rit" : ""}>{x.t}</li>)}</ul> : <span className="hud-vuoto">Niente da fare ✓</span>)}
      {gruppo === "agenda" && Array.isArray(d) && (d.length ? <ul>{d.map((x, i) => <li key={i}><b>{x.o}</b> {x.t}</li>)}</ul> : <span className="hud-vuoto">Nessun impegno</span>)}
      {gruppo === "pasti" && d && (
        <div className="hud-num">
          <b>{d.kcal}</b><span>{d.obiettivo ? `su ${d.obiettivo} kcal` : "kcal"}</span>
          {d.obiettivo ? <div className="hud-barra"><i style={{ width: `${Math.min(100, Math.round((d.kcal / d.obiettivo) * 100))}%`, background: d.kcal > d.obiettivo ? "#ff5d6c" : undefined }} /></div> : null}
        </div>
      )}
      {gruppo === "acqua" && d && (
        <div className="hud-num"><b>{d.valore}/{d.obiettivo}</b><span>bicchieri</span><div className="hud-barra"><i style={{ width: `${Math.min(100, Math.round((d.valore / d.obiettivo) * 100))}%` }} /></div></div>
      )}
      {gruppo === "acqua" && d === null && <span className="hud-vuoto">Nessun dato</span>}
    </div>
  );
}

export function HudSchede({ strumenti, chiave }) {
  const [chiuse, setChiuse] = useState([]);
  const [privato, setPrivato] = useState(false);
  useEffect(() => { setPrivato(getPrivacyMode()); }, [chiave]);
  useEffect(() => { setChiuse([]); }, [chiave]);
  const gruppi = gruppiDa(strumenti).filter((g) => !chiuse.includes(g) && !(privato && g === "pasti"));
  if (!gruppi.length) return null;
  return <div className="hud-schede">{gruppi.map((g, i) => <Scheda key={g} gruppo={g} indice={i} chiave={chiave} onChiudi={() => setChiuse((c) => [...c, g])} />)}</div>;
}

// ── Memoria a vista (Lista + Mappa a neuroni del Secondo Cervello) ──────────────────────────────────
export function HudMemoria({ onChiudi, anteprima = [], documenti = [], onChiedi = null }) {
  const [note, setNote] = useState(undefined);
  const [vista, setVista] = useState("neuroni"); // "neuroni" | "lista"
  useEffect(() => {
    let vivo = true;
    fetch("/api/memoria", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { const l = Array.isArray(d) ? d : d?.memory || d?.notes || []; if (vivo) setNote(l.filter((n) => n && typeof n.text === "string").slice(-18).reverse()); }).catch(() => vivo && setNote(null));
    return () => { vivo = false; };
  }, []);
  async function togli(id) {
    const prima = note;
    setNote((l) => (l || []).filter((n) => n.id !== id));
    // cancellazione rifiutata: il ricordo ricompare (era ancora salvato) e si dice
    const r = await fetch(`/api/memoria/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setNote(prima); avvisaNonSalvato("la cancellazione del ricordo"); }
  }
  const voci = [...anteprima, ...(note || [])];
  const haContenuto = anteprima.length > 0 || (Array.isArray(note) && note.length > 0) || (Array.isArray(documenti) && documenti.length > 0);
  return (
    <aside className="hud-memoria" aria-label="Cosa so di te">
      <header>
        <b>Secondo Cervello</b>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {haContenuto && (
            <button
              type="button"
              onClick={() => setVista((v) => (v === "neuroni" ? "lista" : "neuroni"))}
              style={{ fontSize: 12, padding: "4px 9px", borderRadius: 999, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)", cursor: "pointer" }}
            >
              {vista === "neuroni" ? "Lista" : "Neuroni"}
            </button>
          )}
          <button type="button" onClick={onChiudi} aria-label="Chiudi">✕</button>
        </div>
      </header>
      {anteprima.length > 0 && <p className="hud-nota">E Appello · → Proposta · ✓ Spostata · ! Da verificare · – Invariata. Anteprima temporanea.</p>}
      {note === undefined && <p className="hud-attesa">…</p>}
      {note === null && !documenti.length && <p className="hud-vuoto">Non riesco a leggere la memoria.</p>}
      {Array.isArray(note) && !haContenuto && <p className="hud-vuoto">Non so ancora niente. Dimmi qualcosa da ricordare.</p>}
      {haContenuto && vista === "neuroni" && (
        <GrafoMemoria
          note={voci}
          documenti={documenti}
          onChiedi={onChiedi}
          onElimina={togli}
        />
      )}
      {haContenuto && vista === "lista" && (
        <ul>{voci.map((n) => (
          <li key={n.id}><span>{n.text.replace(/\s+/g, " ").slice(0, 160)}</span>{n.source === "memoria" && <button type="button" onClick={() => togli(n.id)} aria-label="Dimentica questa nota">✕</button>}</li>
        ))}</ul>
      )}
      <p className="hud-nota">Ricordi e documenti del Secondo Cervello. Tocca un neurone per aprirlo o chiedere a Jarvis.</p>
    </aside>
  );
}
