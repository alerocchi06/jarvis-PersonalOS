"use client";

import { useEffect, useState } from "react";
import { IconPlug } from "./icons";

// Stato dei collegamenti (27 nov 2026), in Impostazioni → Collegamenti: per ogni servizio se funziona DAVVERO, non solo
// se un permesso è salvato (Gmail era rimasta rotta per giorni con scritto "Connesso"). Si controlla quando apri la
// categoria (`attivo`), una volta per visita, e col pulsante "Ricontrolla". Dati da /api/stato-collegamenti, sola lettura.

const SEGNO = { ok: "✓", scaduto: "!", dubbio: "?", spento: "–" };

export default function CardStatoCollegamenti({ attivo }) {
  const [dati, setDati] = useState(null);       // { voci, controllatoAlle }
  const [carica, setCarica] = useState(false);
  const [errore, setErrore] = useState(false);

  async function controlla() {
    setCarica(true);
    setErrore(false);
    try {
      const r = await fetch("/api/stato-collegamenti", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      setDati(await r.json());
    } catch {
      setErrore(true);
    } finally {
      setCarica(false);
    }
  }

  // aperta la categoria Collegamenti (un gesto tuo, non l'apertura dell'app): un controllo, se non è già stato fatto
  useEffect(() => {
    if (attivo && !dati && !carica && !errore) controlla();
  }, [attivo]); // eslint-disable-line react-hooks/exhaustive-deps

  const problemi = (dati?.voci || []).filter((v) => v.stato === "scaduto" || v.stato === "dubbio").length;

  return (
    <div className="card c6" id="card-settings-stato-collegamenti">
      <div className="card-head">
        <h3 className="card-title"><IconPlug className="settings-title-icon" aria-hidden="true" />Stato dei collegamenti</h3>
        <button type="button" className="refresh-btn" onClick={controlla} disabled={carica}>{carica ? "Controllo…" : "Ricontrolla"}</button>
      </div>
      {dati && (
        <p className="stato-coll-sintesi">
          {problemi === 0 ? "Tutto a posto." : `${problemi === 1 ? "Un collegamento ha" : `${problemi} collegamenti hanno`} bisogno di te.`}
        </p>
      )}
      {errore && <span className="settings-error">Controllo non riuscito: riprova con «Ricontrolla».</span>}
      {!dati && !errore && <span className="dim">{carica ? "Controllo i collegamenti…" : "Apri per controllare."}</span>}
      {dati && (
        <ul className="stato-coll-lista">
          {dati.voci.map((v) => (
            <li key={v.id} className="stato-coll-voce" data-stato={v.stato}>
              <span className="stato-coll-segno" aria-hidden="true">{SEGNO[v.stato] || "·"}</span>
              <div className="stato-coll-testi">
                <span className="settings-note-label">{v.nome}</span>
                <span className="settings-note-body">{v.testo}</span>
              </div>
              {v.azione && <a className="settings-backup-btn stato-coll-azione" href={v.azione.href}>{v.azione.testo}</a>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
