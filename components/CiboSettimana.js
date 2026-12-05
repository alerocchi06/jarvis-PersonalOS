"use client";

import { useEffect, useState } from "react";
import { GraficoBarre } from "./Grafici";
import { serieGiornaliera, ultimiGiorni, iniziale } from "@/lib/grafici";
import { getTodayKey } from "@/lib/date";
import { cachedFetch } from "@/lib/fetchCache";

// Le calorie della settimana (5 dic 2026, tappa 3 della nuova struttura): una barra per giorno con la linea dell'obiettivo, in cima a Cibo.
// Legge /api/health e /api/nutrition (già in memoria se Corpo li ha letti) solo quando la schermata è aperta. Nessun modello.
export default function CiboSettimana({ active }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    if (!active || d) return;
    Promise.all([cachedFetch("/api/health"), cachedFetch("/api/nutrition")])
      .then(([s, n]) => setD({ righe: s?.rows || [], obiettivo: n?.calorieGoal || null }))
      .catch(() => setD({ righe: [], obiettivo: null }));
  }, [active, d]);
  if (!d) return null;
  const oggi = getTodayKey();
  const valori = serieGiornaliera(d.righe, "calories", oggi, 7);
  const conDati = valori.filter((v) => v != null);
  if (!conDati.length) return null;
  const media = Math.round(conDati.reduce((s, v) => s + v, 0) / conDati.length);
  const chiavi = ultimiGiorni(oggi, 7);
  return (
    <div className="graf-scheda cibo-settimana">
      <h2 className="graf-titolo">Calorie della settimana</h2>
      <p className="graf-grande privacy-sensitive">{media.toLocaleString("it-IT")} <small>kcal di media{d.obiettivo ? ` · obiettivo ${d.obiettivo.toLocaleString("it-IT")}` : ""}</small></p>
      <GraficoBarre titolo="Calorie per giorno" etichette={chiavi.map((k, i) => (i === 6 ? "oggi" : iniziale(k)))} nomi={chiavi.map((k, i) => (i === 6 ? "Oggi" : new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", timeZone: "UTC" })))} valori={valori} unita="kcal" obiettivo={d.obiettivo} />
    </div>
  );
}
