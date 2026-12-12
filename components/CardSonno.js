"use client";

import { useMemo, useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getDateKey } from "@/lib/date";
import { trovaLegami, riepilogoSonno, SOGLIA_SONNO } from "@/lib/legami";
import { IconMoon } from "./icons";
import { oreEMinuti, testoOre } from "@/lib/formatoOre";

// Il sonno (nov 2026): quanto hai dormito, le ultime due settimane a barre e — quando c'è abbastanza storia — i legami
// con il resto dei tuoi dati ("dopo notti corte spendi di più"). Le ore arrivano da sole dalla Scorciatoia di Salute (campo
// sleepHours di /api/health/import): qui non si scrivono a mano. Nessuna chiamata al modello: solo conti sui tuoi giorni.

export default function CardSonno({ active }) {
  const [rows, setRows] = useState([]);
  const [spese, setSpese] = useState([]);

  useAutoRefresh(() => {
    cachedFetch("/api/health", { ttlMs: 5 * 60000 }).then((d) => setRows(d.rows || [])).catch(() => {});
    cachedFetch("/api/expenses").then((d) => setSpese(d.expenses || [])).catch(() => {});
  }, 5 * 60 * 1000, active);

  const oggi = getTodayKey();
  const giorni = useMemo(() => {
    const spesaPerGiorno = new Map();
    for (const e of spese) {
      if (e.amount == null || e.kind === "entrata") continue;
      const k = getDateKey(new Date(e.createdAt));
      spesaPerGiorno.set(k, (spesaPerGiorno.get(k) || 0) + e.amount);
    }
    return rows.map((r) => ({
      date: r.date,
      sonno: r.sleepHours ?? null,
      umore: r.mood ?? null,
      passi: r.steps ?? null,
      kcal: r.mealsCount > 0 ? r.calories : null,
      allenamento: (r.workouts || []).length > 0,
      spesa: spesaPerGiorno.get(r.date) ?? 0,
    }));
  }, [rows, spese]);

  const riepilogo = useMemo(() => riepilogoSonno(giorni, oggi), [giorni, oggi]);
  const legami = useMemo(() => trovaLegami(giorni), [giorni]);
  const barre = useMemo(() => {
    const per = new Map(giorni.map((g) => [g.date, g.sonno]));
    const out = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = getDateKey(d);
      out.push({ key, ore: per.get(key) ?? null });
    }
    return out;
  }, [giorni]);

  const { ultima, media7, corte7, notti } = riepilogo;
  const quando = ultima ? (ultima.oggi ? "stanotte" : `notte del ${new Date(`${ultima.data}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`) : null;

  return (
    <div className="card c6 sonno" id="card-sonno">
      <div className="card-head">
        <h3 className="card-title"><IconMoon /> Sonno</h3>
        {media7 != null && <span className="card-sub">media {testoOre(media7)} negli ultimi giorni{corte7 ? ` · ${corte7} ${corte7 === 1 ? "notte" : "notti"} sotto le ${SOGLIA_SONNO}` : ""}</span>}
      </div>

      <div className="sonno-corpo">
        <div className="sonno-sx">
          <div className="sonno-ultima">
            <b>{(() => { const p = ultima ? oreEMinuti(ultima.ore) : null; return p ? <>{p.h}<small> h </small>{String(p.m).padStart(2, "0")}<small> min</small></> : "—"; })()}</b>
            <span>{quando || "Nessuna notte registrata"}</span>
            {ultima && <span className={`sonno-stato ${ultima.ore >= SOGLIA_SONNO ? "ok" : "corta"}`}>{ultima.ore >= SOGLIA_SONNO ? `sopra le ${SOGLIA_SONNO} ore` : `sotto le ${SOGLIA_SONNO} ore`}</span>}
          </div>
          {barre.filter((b) => b.ore != null).length < 3 ? (
            <p className="sonno-pochi dim">Servono almeno 3 notti per vedere il grafico.</p>
          ) : (
            <div className="sonno-barre" role="img" aria-label="Ore dormite negli ultimi 14 giorni">
              <i className="sonno-linea" style={{ bottom: `${(SOGLIA_SONNO / 10) * 100}%` }} />
              {barre.map((b) => (
                <span key={b.key} className={`sonno-barra${b.ore == null ? " vuota" : b.ore < SOGLIA_SONNO ? " corta" : ""}`} style={{ height: `${b.ore == null ? 4 : Math.min(100, (b.ore / 10) * 100)}%` }} title={b.ore == null ? `${b.key}: nessun dato` : `${b.key}: ${testoOre(b.ore)}`} />
              ))}
            </div>
          )}
        </div>
      </div>
      {legami.length > 0 && <ul className="sonno-legami">{legami.slice(0, 2).map((l) => <li key={l.chiave}>{l.testo}<em>{l.giorni} giorni</em></li>)}</ul>}
    </div>
  );
}
