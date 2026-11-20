"use client";

import { useMemo, useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getDateKey } from "@/lib/date";
import { SOGLIA_SONNO } from "@/lib/legami";
import { obiettivoDa, statoSettimana } from "@/lib/obiettivoSettimana";
import { haFunzione } from "@/lib/app";
import Sparkline from "./Sparkline";
import { testoOre } from "@/lib/formatoOre";

// Il cruscotto di Corpo (nov 2026): gli ANDAMENTI degli ultimi giorni — calorie, sonno, passi, peso, allenamenti, battito —
// ognuno con la sua media e una riga che dice cosa si vede. I numeri di OGGI stanno nei riquadri in cima: qui niente di
// ripetuto, solo il quadro. Dati già letti dalle altre schede (stessa cache), nessuna chiamata al modello.
const num = (v, d = 0) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const media = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);

// Barre: valori (null = giorno vuoto), una soglia facoltativa (linea), un criterio per colorare di "attenzione".
function Barre({ valori, soglia, max, sopra, sotto, titolo }) {
  const tetto = max || Math.max(soglia || 0, ...valori.map((v) => v.v || 0), 1);
  // Con meno di 3 giorni di dati le barre sembrano un grafico rotto (una barra sola in mezzo al vuoto): meglio dirlo.
  if (valori.filter((x) => x.v != null).length < 3) return <p className="cr-pochi">Servono almeno 3 giorni di dati per vedere il grafico.</p>;
  return (
    <div className="cr-barre" role="img" aria-label={titolo}>
      {soglia != null && <i className="cr-soglia" style={{ bottom: `${Math.min(100, (soglia / tetto) * 100)}%` }} />}
      {valori.map((x) => {
        const attenzione = x.v != null && ((sopra != null && x.v > sopra) || (sotto != null && x.v < sotto));
        return <span key={x.k} className={`cr-barra${x.v == null ? " vuota" : ""}${attenzione ? " att" : ""}${x.oggi ? " oggi" : ""}`} style={{ height: `${x.v == null ? 4 : Math.max(6, Math.min(100, (x.v / tetto) * 100))}%` }} title={`${x.k}: ${x.v == null ? "—" : num(x.v, 1)}`} />;
      })}
    </div>
  );
}

function Widget({ titolo, grande, unita, nota, children, privato }) {
  return (
    <div className={`cr-card${privato ? " privacy-sensitive" : ""}`}>
      <div className="cr-testa"><span className="cr-titolo">{titolo}</span></div>
      <div className="cr-num">{grande}{unita && <small> {unita}</small>}</div>
      {children}
      {nota && <span className="cr-nota">{nota}</span>}
    </div>
  );
}

export default function CorpoAndamento({ active }) {
  const [rows, setRows] = useState([]);
  const [obiettivoKcal, setObiettivoKcal] = useState(null);
  const [gym, setGym] = useState({});

  useAutoRefresh(() => {
    cachedFetch("/api/health", { ttlMs: 5 * 60000 }).then((d) => setRows(d.rows || [])).catch(() => {});
    cachedFetch("/api/nutrition").then((d) => setObiettivoKcal(d?.calorieGoal || null)).catch(() => {});
    cachedFetch("/api/profile?light=1").then((d) => setGym(d?.profile?.gymSchedule || {})).catch(() => {});
  }, 5 * 60 * 1000, active);

  const oggi = getTodayKey();
  const g = useMemo(() => {
    const per = new Map(rows.map((r) => [r.date, r]));
    const giorni = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); giorni.push(getDateKey(d)); }
    const serie = (f) => giorni.map((k) => ({ k, v: f(per.get(k)), oggi: k === oggi }));
    return {
      kcal: serie((r) => (r && r.mealsCount > 0 ? r.calories : null)),
      sonno: serie((r) => r?.sleepHours ?? null),
      passi: serie((r) => r?.steps ?? null),
      peso: rows.filter((r) => r.weight != null).slice().sort((a, b) => a.date.localeCompare(b.date)).map((r) => r.weight),
      cuore: rows.filter((r) => r.restingHeartRate != null).slice().sort((a, b) => a.date.localeCompare(b.date)).map((r) => r.restingHeartRate),
      hrv: rows.filter((r) => r.hrv != null).slice().sort((a, b) => a.date.localeCompare(b.date)).map((r) => r.hrv),
    };
  }, [rows, oggi]);
  const ob = obiettivoDa(gym);
  const sett = useMemo(() => statoSettimana(rows, oggi, ob), [rows, oggi, ob]);

  const valori = (s) => s.filter((x) => x.v != null).map((x) => x.v);
  const mKcal = media(valori(g.kcal));
  const kcalOltre = obiettivoKcal ? valori(g.kcal).filter((v) => v > obiettivoKcal).length : 0;
  const mSonno = media(valori(g.sonno));
  const corte = valori(g.sonno).filter((v) => v < SOGLIA_SONNO).length;
  const mPassi = media(valori(g.passi));
  const pesoPrimo = g.peso[0], pesoUltimo = g.peso[g.peso.length - 1];
  const dPeso = g.peso.length > 1 ? Math.round((pesoUltimo - pesoPrimo) * 10) / 10 : null;
  const sedute = sett.settimane.map((w) => ({ k: w.inizio, v: w.giorni, oggi: w.corrente }));

  return (
    <div className="cr-griglia">
      <Widget titolo="Calorie · 14 giorni" grande={mKcal != null ? num(mKcal) : "—"} unita={mKcal != null ? "kcal al giorno" : ""} privato
        nota={mKcal == null ? "Nessun pasto registrato" : obiettivoKcal ? (kcalOltre ? `${kcalOltre} ${kcalOltre === 1 ? "giorno" : "giorni"} sopra l'obiettivo di ${num(obiettivoKcal)}` : `Sempre dentro l'obiettivo di ${num(obiettivoKcal)}`) : "Nessun obiettivo impostato"}>
        <Barre valori={g.kcal} soglia={obiettivoKcal} sopra={obiettivoKcal} titolo="Calorie degli ultimi 14 giorni" />
      </Widget>

      {haFunzione("corpoAvanzato") && (
        <Widget titolo="Sonno · 14 giorni" grande={mSonno != null ? testoOre(mSonno) : "—"} unita={mSonno != null ? "a notte" : ""}
          nota={mSonno == null ? "Arriva dal Watch" : corte ? `${corte} ${corte === 1 ? "notte" : "notti"} sotto le ${SOGLIA_SONNO} ore` : `Nessuna notte sotto le ${SOGLIA_SONNO} ore`}>
          <Barre valori={g.sonno} soglia={SOGLIA_SONNO} max={10} sotto={SOGLIA_SONNO} titolo="Ore dormite negli ultimi 14 giorni" />
        </Widget>
      )}

      <Widget titolo="Passi · 14 giorni" grande={mPassi != null ? num(mPassi) : "—"} unita={mPassi != null ? "al giorno" : ""} nota={mPassi == null ? "Nessun dato dal telefono" : `${valori(g.passi).length} giorni con dati`}>
        <Barre valori={g.passi} titolo="Passi degli ultimi 14 giorni" />
      </Widget>

      <Widget titolo="Peso · 30 giorni" privato grande={pesoUltimo != null ? num(pesoUltimo, 1) : "—"} unita={pesoUltimo != null ? "kg" : ""}
        nota={dPeso == null ? (pesoUltimo != null ? "Un solo peso registrato" : "Nessun peso registrato") : dPeso === 0 ? "Stabile nel periodo" : `${dPeso > 0 ? "+" : "−"}${num(Math.abs(dPeso), 1)} kg nel periodo`}>
        <div className="cr-linea"><Sparkline values={g.peso} width={260} height={56} /></div>
      </Widget>

      {haFunzione("palestra") && (
        <Widget titolo="Allenamenti · 8 settimane" grande={sett.fatti} unita={ob ? `/ ${ob} questa settimana` : "questa settimana"}
          nota={ob ? (sett.fila > 0 ? `${sett.fila} ${sett.fila === 1 ? "settimana" : "settimane"} di fila con l'obiettivo raggiunto` : "Nessuna serie di settimane ancora") : "Imposta un obiettivo in Allenamento"}>
          <Barre valori={sedute} soglia={ob} max={7} titolo="Giorni di allenamento per settimana" />
        </Widget>
      )}

      {haFunzione("corpoAvanzato") && (g.cuore.length > 0 || g.hrv.length > 0) && (
        <Widget titolo="Battito a riposo e HRV" grande={g.cuore.length ? num(g.cuore[g.cuore.length - 1]) : "—"} unita="bpm a riposo"
          nota={g.hrv.length ? `HRV ${num(g.hrv[g.hrv.length - 1])} ms · media ${num(media(g.hrv.slice(-14)))} ms` : "HRV non ancora ricevuto"}>
          <div className="cr-linea"><Sparkline values={g.cuore.slice(-30)} width={260} height={40} /></div>
        </Widget>
      )}
    </div>
  );
}
