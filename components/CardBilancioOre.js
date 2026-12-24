"use client";

import { useCallback, useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { CATEGORIE, NOMI } from "@/lib/bilancioOre";
import InfoButton from "./InfoButton";
import { avvisaNonSalvato } from "@/lib/avviso";

// Il bilancio delle ore (5 dic 2026, lib/bilancioOre.js): quante ore volevi dare a studio, sport, amici e svago questa settimana, e
// quante ne hai date davvero (solo il tempo certo: impegni passati con un orario, task chiusi con una durata). Nella Review
// (components/ScreenReview.js). Nessuna AI.
export default function CardBilancioOre({ active = true }) {
  const [dati, setDati] = useState(null);
  const [modifica, setModifica] = useState(null);   // null | { studio: "20", … } mentre scrivi le ore volute
  const carica = useCallback(() => fetch("/api/bilancio-ore").then((r) => (r.ok ? r.json() : null)).then((d) => d && setDati(d)).catch(() => {}), []);
  useAutoRefresh(carica, 10 * 60000, active);

  async function salva(e) {
    e.preventDefault();
    const obiettivi = Object.fromEntries(Object.entries(modifica).filter(([, v]) => String(v).trim() !== "").map(([k, v]) => [k, Number(String(v).replace(",", "."))]));
    const r = await fetch("/api/bilancio-ore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ obiettivi }) }).catch(() => null);
    if (r?.ok) { setModifica(null); carica(); }
    else avvisaNonSalvato("il bilancio delle ore");
  }

  if (!dati) return null;
  const nessunObiettivo = !Object.keys(dati.obiettivi || {}).length;
  return (
    <div className="card c12" id="card-bilancio-ore">
      <div className="card-head">
        <h3 className="card-title">
          Bilancio delle ore
          <InfoButton label="Bilancio delle ore" text="Le ore che volevi dare a ogni cosa questa settimana, accanto a quelle vere. Conto solo il tempo certo: impegni già passati con un orario (calendario, lezioni) e task chiusi con una durata (⏱). Il resto non lo invento." />
        </h3>
        {!modifica && (
          <button type="button" className="refresh-btn bilancio-imposta" onClick={() => setModifica(Object.fromEntries(CATEGORIE.map((c) => [c, dati.obiettivi?.[c] ?? ""])))}>
            {nessunObiettivo ? "Imposta" : "Modifica"}
          </button>
        )}
      </div>
      {modifica ? (
        <form className="bilancio-form" onSubmit={salva}>
          <p className="dim">Quante ore vorresti dare a ogni cosa questa settimana?</p>
          {CATEGORIE.map((c) => (
            <label key={c} className="bilancio-campo">
              <span>{NOMI[c]}</span>
              <input type="number" min="0" max="80" step="0.5" inputMode="decimal" value={modifica[c]} onChange={(e) => setModifica((m) => ({ ...m, [c]: e.target.value }))} aria-label={`Ore volute per ${NOMI[c]}`} />
              <span className="dim">ore</span>
            </label>
          ))}
          <div className="bilancio-azioni">
            <button type="submit" className="refresh-btn">Salva</button>
            <button type="button" className="refresh-btn" onClick={() => setModifica(null)}>Annulla</button>
          </div>
        </form>
      ) : dati.righe.length === 0 ? (
        <p className="dim bilancio-vuoto">{nessunObiettivo ? "Imposta le ore che vuoi dare a studio, sport, amici e svago: qui vedrai quante ne dai davvero." : "Questa settimana non c'è ancora tempo certo da contare."}</p>
      ) : (
        <ul className="bilancio-righe">
          {dati.righe.map((r) => (
            <li key={r.categoria}>
              <div className="bilancio-testa">
                <span>{r.nome}</span>
                <span className="dim">{r.vere} h{r.volute != null ? ` su ${r.volute}` : ""}</span>
              </div>
              {r.volute != null && (
                <div className="bilancio-barra" role="img" aria-label={`${r.nome}: ${r.vere} ore su ${r.volute}`}>
                  <span style={{ width: `${Math.min(100, r.perc)}%` }} className={r.perc >= 100 ? "piena" : ""} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
