"use client";

import { useEffect, useState } from "react";
import { APP } from "@/lib/app";
import { getCurrentHour } from "@/lib/date";
import { soloOra } from "@/lib/tempo";
import {
  leggiStatoIniziativa,
  salvaStatoIniziativa,
  suggerimentiIniziativa,
} from "@/lib/iniziativa";

// Mark X · Iniziativa: una sola riga ultra-discreta nella Home di Jarvis, SOLO quando
// c'è un suggerimento davvero utile adesso. Nessun riquadro "Silenzio notturno" o vuoto.
export default function HomeIniziativa({
  ok,
  oggi,
  fase,
  privato,
  meteo,
  eventiOggi,
  lezione,
  daFare,
  ritardo,
  esame,
  giorniAdEsame,
  carte,
  vociStudio,
  pasto,
  acqua,
  sum,
  onChangeScreen,
  onApriGiornata,
  onApriCibo,
  onAggiungiAcqua,
}) {
  const [pronto, setPronto] = useState(false);
  const [stato, setStato] = useState({ livello: "normale", silenzioFino: null, chiusiOggi: [], dataChiusi: null });
  const [orologio, setOrologio] = useState({ ora: null, adessoMs: null });

  useEffect(() => {
    if (APP.id !== "jarvis") return undefined;
    setStato(leggiStatoIniziativa(oggi));
    const aggiorna = () => setOrologio({ ora: getCurrentHour(), adessoMs: Date.now() });
    aggiorna();
    setPronto(true);
    const id = setInterval(aggiorna, 60000);
    return () => clearInterval(id);
  }, [oggi]);

  if (APP.id !== "jarvis" || !ok || !pronto) return null;

  function aggiornaStato(prossimo) {
    const pulito = { ...prossimo, dataChiusi: oggi || prossimo.dataChiusi || null };
    setStato(pulito);
    salvaStatoIniziativa(pulito);
  }

  function chiudiSpunto(chiave) {
    if (!chiave || stato.chiusiOggi.includes(chiave)) return;
    aggiornaStato({ ...stato, chiusiOggi: [...stato.chiusiOggi, chiave] });
  }

  function eseguiAzione(azione) {
    if (!azione) return;
    if (azione.tipo === "giornata") onApriGiornata?.();
    else if (azione.tipo === "cibo") onApriCibo?.();
    else if (azione.tipo === "acqua") onAggiungiAcqua?.();
    else if (azione.tipo === "schermata" && azione.target) onChangeScreen?.(azione.target);
  }

  const { silenzio, suggerimenti } = suggerimentiIniziativa({
    oggi,
    ora: orologio.ora,
    adessoMs: orologio.adessoMs,
    fase,
    livello: stato.livello,
    silenzioFino: stato.silenzioFino,
    chiusi: stato.chiusiOggi,
    privato,
    meteo,
    eventiOggi,
    lezione,
    daFare,
    ritardo,
    esame,
    giorniAdEsame,
    carte,
    vociStudio,
    pasto,
    acqua,
    sum,
    soloOra,
  });

  // Nessun riquadro vuoto, nessun avviso "Silenzio notturno" e nessun pannello controlli in Home:
  // compare solo una singola riga discreta quando c'è davvero uno spunto utile adesso.
  if (silenzio.silenzioso || suggerimenti.length === 0) return null;

  const s = suggerimenti[0];

  return (
    <div
      className="iniz-riga-unica"
      role="status"
      aria-label="Suggerimento di Jarvis"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 12px",
        margin: "6px 0",
        borderRadius: 12,
        background: "color-mix(in srgb, var(--bg-card) 72%, transparent)",
        border: "1px solid var(--border)",
        fontSize: "var(--fs-sm)",
      }}
    >
      <span aria-hidden="true" style={{ fontSize: 14, flexShrink: 0 }}>{s.icona}</span>
      <span style={{ flex: 1, minWidth: 0, color: "var(--text-dim)", lineHeight: 1.35 }}>{s.testo}</span>
      {s.azione && (
        <button
          type="button"
          onClick={() => eseguiAzione(s.azione)}
          style={{
            appearance: "none",
            border: "1px solid var(--border-strong)",
            background: "var(--bg-sunken)",
            color: "var(--text)",
            borderRadius: 999,
            minHeight: 40,
            padding: "6px 14px",
            fontFamily: "inherit",
            fontSize: "var(--fs-xs)",
            fontWeight: 600,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {s.azione.etichetta}
        </button>
      )}
      <button
        type="button"
        onClick={() => chiudiSpunto(s.chiave)}
        aria-label="Nascondi per oggi"
        title="Nascondi per oggi"
        style={{
          appearance: "none",
          border: 0,
          background: "transparent",
          color: "var(--text-dim)",
          minWidth: 40,
          minHeight: 40,
          borderRadius: 999,
          cursor: "pointer",
          fontSize: 13,
          display: "inline-grid",
          placeItems: "center",
        }}
      >
        ✕
      </button>
    </div>
  );
}
