"use client";

import { useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getDateKey } from "@/lib/date";
import { IconHeart, IconChevronDown } from "./icons";
import AreaChart from "./AreaChart";
import CardObiettivoPeso from "./CardObiettivoPeso";
import { haFunzione } from "@/lib/app";

function fmtDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short" });
}

// Solo lettura e aggregazione — niente modello, niente scrittura (Parte 5.6).
// È la scheda più economica del sistema: il premio per aver fatto bene
// Nutrizione.
// Le calorie degli ultimi 14 giorni, una barra al giorno, con la riga
// dell'obiettivo: si vede subito quali giorni hanno sforato (barra
// arancione) e quali no. Dai dati che la scheda ha già (/api/health).
function KcalBars({ rows, goal }) {
  const days = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    days.push(getDateKey(d));
  }
  const byDate = Object.fromEntries((rows || []).map((r) => [r.date, r]));
  const values = days.map((k) => ({ key: k, kcal: byDate[k]?.mealsCount > 0 ? byDate[k].calories : null }));
  if (!values.some((v) => v.kcal != null)) return null;
  const max = Math.max(goal || 0, ...values.map((v) => v.kcal || 0), 1);
  return (
    <div className="kcal-bars" aria-label="Calorie degli ultimi 14 giorni">
      <div className="kcal-bars-head">
        <span>Calorie · 14 giorni</span>
        {goal && <span className="kcal-bars-goal-label">obiettivo {goal}</span>}
      </div>
      <div className="kcal-bars-plot">
        {goal && <span className="kcal-bars-goal" style={{ bottom: `${(goal / max) * 100}%` }} />}
        {values.map((v) => (
          <span
            key={v.key}
            className={`kcal-bar${v.kcal == null ? " empty" : goal && v.kcal > goal ? " over" : ""}${v.key === days[13] ? " today" : ""}`}
            style={{ "--h": `${v.kcal == null ? 0 : (v.kcal / max) * 100}%` }}
            title={`${new Date(v.key).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}: ${v.kcal == null ? "nessun pasto" : `${v.kcal} kcal`}`}
          />
        ))}
      </div>
    </div>
  );
}

// sezione: "cibo" = le calorie degli ultimi giorni e lo storico giorno per giorno; "peso" = l'ultima pesata e il grafico del peso.
// Senza sezione, tutto insieme (come prima). Le due metà stanno in schede diverse della schermata Corpo (Cibo e Recupero).
export default function CardSalute({ active, sezione = "tutto" }) {
  const [data, setData] = useState({ rows: [], averages: {}, registeredDays: 0 });
  const [calorieGoal, setCalorieGoal] = useState(null);
  const [expanded, setExpanded] = useState(null);
  // Lo storico giorno per giorno può crescere parecchio — a scomparsa,
  // chiuso di default: le metriche in cima restano sempre visibili,
  // il dettaglio si apre solo quando serve davvero.
  const [showHistory, setShowHistory] = useState(false);
  const [dietKcal, setDietKcal] = useState(null);

  // cachedFetch: la stessa /api/health la legge anche CardNutrizione nella
  // stessa sezione — una richiesta sola.
  useAutoRefresh(() => {
    cachedFetch("/api/health").then(setData).catch(() => {});
  }, 5 * 60 * 1000, active);

  // Obiettivo calorie e kcal della dieta: dalla stessa lettura leggera che
  // fa già Nutrizione (condivisa dalla cache), non da tutto il profilo.
  useAutoRefresh(() => {
    cachedFetch("/api/nutrition")
      .then((d) => {
        setCalorieGoal(d.calorieGoal || null);
        setDietKcal(d.dietKcal || null);
      })
      .catch(() => {});
  }, 90000, active);


  // La colonna del peso compare solo quando i dati ci sono davvero (Parte
  // 5.6) — non si costruisce in anticipo una colonna vuota.
  const hasWeight = data.rows.some((r) => r.weight != null);
  const hasSteps = data.rows.some((r) => r.steps != null);
  const hasActiveEnergy = data.rows.some((r) => r.activeEnergy != null);

  return (
    <div className={`card ${sezione === "tutto" ? "c5" : sezione === "peso" ? "c6 salute-peso" : "c12 salute-cibo"}`} id="card-salute">
      <div className="card-head">
        {/* nella pagina Peso il titolo è già in cima alla pagina: qui non si ripete */}
        {sezione !== "peso" && <h3 className="card-title"><IconHeart />{sezione === "cibo" ? "Calorie e storico" : "Salute · ultimi 30gg"}</h3>}
        <span className="card-sub">
          {sezione === "peso" ? "Ultimi 30 giorni" : `media su ${data.registeredDays} ${data.registeredDays === 1 ? "giorno registrato" : "giorni registrati"}`}
        </span>
      </div>

      {/* Peso: il numero in grande, come primo elemento della pagina  */}
      {sezione === "peso" && hasWeight && (() => {
        const u = data.rows.find((r) => r.weight != null);
        return (
          <div className="peso-hero privacy-sensitive">
            <b>{Number(u.weight).toLocaleString("it-IT", { maximumFractionDigits: 1 })}<small> kg</small></b>
            <span>ultima pesata · {new Date(`${u.date}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}</span>
          </div>
        );
      })()}


      {data.rows.length === 0 ? (
        <span className="dim" style={{ fontSize: "12px" }}>Nessun dato ancora — registra un pasto in Nutrizione</span>
      ) : (
        <>
          {sezione !== "peso" && <KcalBars rows={data.rows} goal={calorieGoal || dietKcal || null} />}
          {hasWeight && sezione !== "cibo" && !(sezione === "peso" && haFunzione("corpoAvanzato")) && (
            <div className="privacy-sensitive">
              <AreaChart
                points={data.rows.filter((r) => r.weight != null).slice().reverse().map((r) => ({ date: r.date, value: r.weight }))}
                format={(v) => `${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 2 })} kg`}
                height={96}
                color="var(--accent)"
                invert
                timeScale
                until={getTodayKey()}
              />
            </div>
          )}
          {sezione === "peso" && haFunzione("corpoAvanzato") && <CardObiettivoPeso active={active} incorporata />}
          {sezione !== "peso" && <button
            type="button"
            className={`health-history-toggle${showHistory ? " open" : ""}`}
            onClick={() => setShowHistory((s) => !s)}
          >
            {showHistory ? "Nascondi storico" : "Mostra storico"} <IconChevronDown />
          </button>}
          {showHistory && sezione !== "peso" && (
          <div className="health-table-wrap">
            <table className="hist">
              <thead>
                <tr>
                  <th>Giorno</th>
                  <th className="num">Kcal</th>
                  <th className="num">Prot.</th>
                  <th className="num">Carb.</th>
                  <th className="num">Grassi</th>
                  <th className="num">Pasti</th>
                  {hasWeight && <th className="num">Peso</th>}
                  {hasSteps && <th className="num">Passi</th>}
                  {hasActiveEnergy && <th className="num">Attive</th>}
                </tr>
              </thead>
              <tbody>
                {data.rows.flatMap((r) => {
                  const mainRow = (
                    <tr key={r.date} onClick={() => setExpanded(expanded === r.date ? null : r.date)} style={{ cursor: "pointer" }}>
                      <td>{fmtDate(r.date)}</td>
                      <td className="num">{r.calories}</td>
                      <td className="num">{r.protein}</td>
                      <td className="num">{r.carbs}</td>
                      <td className="num">{r.fat}</td>
                      <td className="num">{r.mealsCount}</td>
                      {hasWeight && <td className="num privacy-sensitive">{r.weight != null ? `${r.weight}kg` : "—"}</td>}
                      {hasSteps && <td className="num">{r.steps != null ? r.steps.toLocaleString("it-IT") : "—"}</td>}
                      {hasActiveEnergy && <td className="num">{r.activeEnergy != null ? `${Math.round(r.activeEnergy)}kcal` : "—"}</td>}
                    </tr>
                  );
                  if (expanded !== r.date) return [mainRow];
                  const mealRows = r.meals.map((m) => (
                    <tr key={m.id} className="health-meal-row">
                      <td colSpan={2}>
                        {new Date(m.time).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })} · {m.name}
                      </td>
                      <td className="num">{m.protein}g</td>
                      <td className="num">{m.carbs}g</td>
                      <td className="num">{m.fat}g</td>
                      <td className="num">{m.calories}</td>
                      {hasWeight && <td></td>}
                      {hasSteps && <td></td>}
                      {hasActiveEnergy && <td></td>}
                    </tr>
                  ));
                  return [mainRow, ...mealRows];
                })}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}
    </div>
  );
}
