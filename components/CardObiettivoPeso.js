"use client";

import { useEffect, useMemo, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch, clearFetchCache } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { rettaIdeale, statoPeso, propostaDieta, giorniTra, aggiungiGiorni } from "@/lib/pesoObiettivo";
import { IconScale } from "./icons";
import AreaChart from "./AreaChart";
import { APP } from "@/lib/app";

// L'obiettivo di peso (nov 2026): il peso che vuoi raggiungere, la linea del percorso contro le tue pesate e, una volta
// a settimana, una PROPOSTA sulle calorie del giorno in base a come sta davvero andando il peso. Non cambia niente da
// sola: la proposta si applica solo se premi "Applica". Nessuna chiamata al modello: sono conti sul tuo ritmo.
const kg = (v, d = 1) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const giornoBreve = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
const RIMANDA_KEY = "jarvis:dieta-rimandata";

// il lunedì della settimana di una data (per "non ora": la proposta torna alla settimana dopo)
function lunedi(data) {
  const d = new Date(`${data}T12:00:00Z`);
  const giorno = (d.getUTCDay() + 6) % 7;
  return aggiungiGiorni(data, -giorno);
}

function Grafico({ retta, pesi, oggi }) {
  const W = 600, H = 190, PAD = { l: 40, r: 14, t: 12, b: 26 };
  const fine = retta.endDate > oggi ? retta.endDate : oggi;
  const totali = Math.max(1, giorniTra(retta.startDate, fine));
  const punti = pesi.filter((p) => p.date >= retta.startDate).sort((a, b) => a.date.localeCompare(b.date));
  const valori = [retta.startWeight, retta.target, ...punti.map((p) => p.weight)];
  const min = Math.min(...valori) - 1, max = Math.max(...valori) + 1;
  const x = (data) => PAD.l + (giorniTra(retta.startDate, data) / totali) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - min) / (max - min)) * (H - PAD.t - PAD.b);
  const linea = punti.map((p) => `${x(p.date)},${y(p.weight)}`).join(" ");
  const ultimo = punti[punti.length - 1];
  return (
    <svg className="ob-grafico" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Il tuo peso contro la linea del percorso">
      {[0, 0.5, 1].map((t) => { const v = min + (max - min) * t; return <g key={t}><line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="ob-gr" /><text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" className="ob-et">{kg(v, 0)}</text></g>; })}
      <line x1={x(retta.startDate)} y1={y(retta.startWeight)} x2={x(retta.endDate)} y2={y(retta.target)} className="ob-ideale" />
      {linea && <polyline points={linea} className="ob-reale" />}
      {ultimo && <circle cx={x(ultimo.date)} cy={y(ultimo.weight)} r="5" className="ob-punto" />}
      <line x1={x(oggi)} x2={x(oggi)} y1={PAD.t} y2={H - PAD.b} className="ob-oggi" />
      <text x={x(retta.startDate)} y={H - 6} className="ob-et" textAnchor="start">{giornoBreve(retta.startDate)}</text>
      <text x={x(retta.endDate)} y={H - 6} className="ob-et" textAnchor="end">{giornoBreve(retta.endDate)}</text>
    </svg>
  );
}

// incorporata: dentro la scheda Peso (components/CardSalute.js), senza cornice e titolo suoi — il grafico del peso diventa quello del
// percorso verso l'obiettivo. Senza un obiettivo mostra il solo grafico del peso e un tasto per impostarlo.
export default function CardObiettivoPeso({ active, incorporata = false }) {
  const [rows, setRows] = useState([]);
  const [profilo, setProfilo] = useState(null);
  const [target, setTarget] = useState("");
  const [data, setData] = useState("");
  const [partenza, setPartenza] = useState("");
  const [modifica, setModifica] = useState(false);
  const [stato, setStato] = useState({ salvo: false, errore: null, fatto: null });
  const [rimandata, setRimandata] = useState(null);

  useEffect(() => { try { setRimandata(localStorage.getItem(RIMANDA_KEY)); } catch {} }, []);
  useAutoRefresh(() => {
    cachedFetch("/api/health", { ttlMs: 5 * 60000 }).then((d) => setRows(d.rows || [])).catch(() => {});
    cachedFetch("/api/profile").then((d) => setProfilo(d.profile || {})).catch(() => {});
  }, 5 * 60 * 1000, active);

  const oggi = getTodayKey();
  const pesi = useMemo(() => rows.filter((r) => r.weight != null).map((r) => ({ date: r.date, weight: r.weight })), [rows]);
  const ultimo = useMemo(() => pesi.slice().sort((a, b) => b.date.localeCompare(a.date))[0] || null, [pesi]);
  const goal = profilo?.weightGoal || null;
  const retta = useMemo(() => rettaIdeale(goal), [goal]);
  const sul = useMemo(() => (retta && ultimo ? statoPeso(retta, ultimo) : null), [retta, ultimo]);
  const kcalAttuale = profilo?.calorieGoal;
  const proposta = useMemo(() => propostaDieta({ pesi, goal, kcalAttuale, oggi }), [pesi, goal, kcalAttuale, oggi]);
  const proposteSospese = rimandata && rimandata >= lunedi(oggi);

  async function scriviProfilo(patch) {
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "salvataggio fallito");
    const d = await res.json();
    setProfilo(d.profile);
    clearFetchCache();
    notifyCapture();
  }

  async function salvaObiettivo(ev) {
    ev.preventDefault();
    const t = parseFloat(target.replace(",", "."));
    const p = partenza ? parseFloat(partenza.replace(",", ".")) : ultimo?.weight;
    if (!(t > 20 && t < 400)) { setStato({ salvo: false, errore: "Scrivi il peso che vuoi raggiungere, in kg.", fatto: null }); return; }
    if (!(p > 20 && p < 400)) { setStato({ salvo: false, errore: "Non ho una pesata da cui partire: scrivi il tuo peso di oggi.", fatto: null }); return; }
    if (data && data <= oggi) { setStato({ salvo: false, errore: "La data deve essere nel futuro.", fatto: null }); return; }
    setStato({ salvo: true, errore: null, fatto: null });
    try {
      await scriviProfilo({ weightGoal: { target: t, startWeight: p, startDate: oggi, targetDate: data || null } });
      setModifica(false); setStato({ salvo: false, errore: null, fatto: null });
    } catch (e) {
      setStato({ salvo: false, errore: `Non sono riuscito a salvare (${e.message}). Se resta così, esegui la migrazione 059 su Supabase.`, fatto: null });
    }
  }

  async function togli() {
    setStato({ salvo: true, errore: null, fatto: null });
    try { await scriviProfilo({ weightGoal: null }); setModifica(false); setStato({ salvo: false, errore: null, fatto: null }); }
    catch (e) { setStato({ salvo: false, errore: `Non sono riuscito a togliere l'obiettivo (${e.message}).`, fatto: null }); }
  }

  async function applica() {
    setStato({ salvo: true, errore: null, fatto: null });
    try { await scriviProfilo({ calorieGoal: proposta.kcalNuovo }); setStato({ salvo: false, errore: null, fatto: `Fatto: ora l'obiettivo è ${proposta.kcalNuovo} kcal al giorno.` }); }
    catch (e) { setStato({ salvo: false, errore: `Non sono riuscito ad applicarla (${e.message}).`, fatto: null }); }
  }

  function nonOra() {
    const adesso = aggiungiGiorni(lunedi(oggi), 7);
    try { localStorage.setItem(RIMANDA_KEY, adesso); } catch {}
    setRimandata(adesso);
  }

  function apriModifica() {
    setTarget(goal ? String(goal.target) : ""); setData(goal?.targetDate || ""); setPartenza(""); setModifica(true);
  }

  const mostraForm = retta ? modifica : (incorporata ? modifica : true);

  return (
    <div className={incorporata ? "obiettivo-peso incorporato" : "card c12 obiettivo-peso"} id={incorporata ? undefined : "card-obiettivo-peso"}>
      {!incorporata && <div className="card-head">
        <h3 className="card-title"><IconScale /> Obiettivo di peso</h3>
        {retta && !modifica && <span className="card-sub">{kg(retta.target)} kg{goal.targetDate ? ` entro il ${giornoBreve(goal.targetDate)}` : ` · circa ${giornoBreve(retta.endDate)} a un ritmo prudente`} · {kg(Math.abs(retta.kgSettimana), 2)} kg a settimana</span>}
      </div>}

      {incorporata && !retta && !modifica && (
        <div className="ob-senza">
          <div className="privacy-sensitive"><AreaChart points={pesi.slice().sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ date: p.date, value: p.weight }))} format={(v) => `${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 2 })} kg`} height={96} color="var(--accent)" invert timeScale until={oggi} /></div>
          <button type="button" className="ob-imposta" onClick={apriModifica}>+ Imposta un obiettivo di peso</button>
        </div>
      )}
      <div className="ob-corpo" hidden={incorporata && !retta && !modifica}>
        <div className="ob-sx privacy-sensitive">
          {retta && !modifica && (
            <>
              <Grafico retta={retta} pesi={pesi} oggi={oggi} />
              {sul && <p className={`ob-stato ${sul.lato.replace(" ", "-")}`}>{sul.testo}</p>}
              <div className="ob-azioni"><button type="button" onClick={apriModifica}>Cambia obiettivo</button><button type="button" className="ob-togli" onClick={togli} disabled={stato.salvo}>Togli</button></div>
            </>
          )}
          {mostraForm && (
            <form className="ob-form" onSubmit={salvaObiettivo}>
              <p className="dim">{retta ? "Cambia il peso o la data. Il percorso riparte da oggi." : `Scrivi il peso che vuoi raggiungere. La data è facoltativa: senza, ${APP.nome} usa un ritmo prudente (0,5 kg a settimana per scendere, 0,25 per salire).`}</p>
              <label><span>Peso obiettivo (kg)</span><input type="text" inputMode="decimal" placeholder="es. 85" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
              <label><span>Entro il (facoltativo)</span><input type="date" value={data} min={aggiungiGiorni(oggi, 1)} onChange={(e) => setData(e.target.value)} /></label>
              {!ultimo && <label><span>Il tuo peso di oggi (kg)</span><input type="text" inputMode="decimal" placeholder="es. 92" value={partenza} onChange={(e) => setPartenza(e.target.value)} /></label>}
              <div className="ob-azioni"><button type="submit" className="ob-primario" disabled={stato.salvo || !target.trim()}>{stato.salvo ? "…" : "Salva obiettivo"}</button>{retta && <button type="button" onClick={() => setModifica(false)}>Annulla</button>}</div>
            </form>
          )}
          {stato.errore && <p className="ob-errore">{stato.errore}</p>}
        </div>

        <div className="ob-dx" hidden={!retta}>
          <span className="ob-titolo">Calorie</span>
          {proposta.stato === "nessun-obiettivo" && <span className="dim ob-nota">Appena imposti un obiettivo, ogni settimana ti dico se le calorie vanno bene o se conviene cambiarle.</span>}
          {proposta.stato === "arrivato" && <p className="ob-ok">Hai raggiunto il peso che volevi. Puoi tenere le calorie come sono o impostare un nuovo obiettivo.</p>}
          {proposta.stato === "pochi-dati" && <span className="dim ob-nota">{proposta.motivo}</span>}
          {proposta.stato === "in-linea" && <p className="ob-ok">Calorie in linea: {kcalAttuale} al giorno.</p>}
          {proposta.stato === "al-minimo" && <p className="ob-nota-forte">{proposta.motivo}</p>}
          {(proposta.stato === "riduci" || proposta.stato === "aumenta") && !proposteSospese && !stato.fatto && (
            <div className="ob-proposta">
              <p className="ob-numeri"><b>{kcalAttuale} → {proposta.kcalNuovo}</b> <small>kcal al giorno ({proposta.cambio > 0 ? "+" : "−"}{Math.abs(proposta.cambio)})</small></p>
              <p className="ob-motivo">{proposta.motivo}</p>
              {proposta.avviso && <p className="ob-nota-forte">{proposta.avviso}</p>}
              <div className="ob-azioni"><button type="button" className="ob-primario" onClick={applica} disabled={stato.salvo}>Applica</button><button type="button" onClick={nonOra}>Non ora</button></div>
            </div>
          )}
          {(proposta.stato === "riduci" || proposta.stato === "aumenta") && proposteSospese && !stato.fatto && <span className="dim ob-nota">Proposta rimandata: te la ripropongo la settimana prossima.</span>}
          {stato.fatto && <p className="ob-ok">{stato.fatto}</p>}
        </div>
      </div>
    </div>
  );
}
