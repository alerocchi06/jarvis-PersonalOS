"use client";

import { useMemo, useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { giorniTra } from "@/lib/pesoObiettivo";
import Sparkline from "./Sparkline";
import { IconPulse } from "./icons";

// Dal Watch (nov 2026): il battito a riposo e l'HRV (la variabilità del battito, un segnale di recupero), con l'andamento degli
// ultimi giorni. Tutto arriva dalla Scorciatoia di Salute in /api/health/import;
// qui si legge soltanto. Nessuna chiamata al modello.
const num = (v, d = 0) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const quando = (data, oggi) => { const g = giorniTra(data, oggi); return g <= 0 ? "oggi" : g === 1 ? "ieri" : `${g} giorni fa`; };

export default function CardWatch({ active }) {
  const [rows, setRows] = useState([]);
  useAutoRefresh(() => {
    cachedFetch("/api/health", { ttlMs: 5 * 60000 }).then((d) => setRows(d.rows || [])).catch(() => {});
  }, 5 * 60 * 1000, active);

  const oggi = getTodayKey();
  const dalPiuVecchio = useMemo(() => rows.slice().sort((a, b) => a.date.localeCompare(b.date)), [rows]);
  const serie = (campo) => dalPiuVecchio.filter((r) => r[campo] != null).map((r) => ({ date: r.date, v: r[campo] }));
  const cuore = serie("restingHeartRate");
  const hrv = serie("hrv");
  const ultimoCuore = cuore[cuore.length - 1];
  const ultimoHrv = hrv[hrv.length - 1];
  const vuoto = cuore.length === 0 && hrv.length === 0;

  return (
    <div className="card c6 watch" id="card-watch">
      <div className="card-head">
        <h3 className="card-title"><IconPulse /> Dal Watch</h3>
      </div>

      {!vuoto && (
        <div className="watch-corpo">
          <div className="watch-metriche">
            <div className="watch-metrica">
              <span>Battito a riposo</span>
              <b>{ultimoCuore ? num(ultimoCuore.v) : "—"}<small> bpm</small></b>
              <em>{cuore.length > 1 ? `media ${num(media(cuore.slice(-14).map((x) => x.v)))} negli ultimi giorni` : ultimoCuore ? quando(ultimoCuore.date, oggi) : "nessun dato"}</em>
              {cuore.length > 1 && <Sparkline values={cuore.slice(-30).map((x) => x.v)} width={180} height={30} />}
            </div>
            <div className="watch-metrica">
              <span>HRV</span>
              <b>{ultimoHrv ? num(ultimoHrv.v) : "—"}<small> ms</small></b>
              <em>{hrv.length > 1 ? `media ${num(media(hrv.slice(-14).map((x) => x.v)))} negli ultimi giorni` : ultimoHrv ? quando(ultimoHrv.date, oggi) : "nessun dato"}</em>
              {hrv.length > 1 && <Sparkline values={hrv.slice(-30).map((x) => x.v)} width={180} height={30} />}
            </div>
          </div>
        </div>
      )}

      {vuoto && <p className="dim watch-nota">Battito a riposo e HRV compaiono qui quando la Scorciatoia li manda.</p>}
    </div>
  );
}
