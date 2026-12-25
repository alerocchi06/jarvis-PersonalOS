"use client";

import dynamic from "next/dynamic";
import { IconBell, IconBook, IconNews, IconClipboardCheck, IconSettings, IconSparkles, IconTarget, IconPulse } from "./icons";
import { useTabScelta, scegliTab, TAB_DI_SERIE } from "@/lib/tabScelta";
import { APP, haFunzione } from "@/lib/app";
const CardCanale = dynamic(() => import("./CardCanale"), { ssr: false });
import TitoloGrande from "./TitoloGrande";

// Su telefono la barra in basso ha cinque posti: le schermate meno usate
// stanno qui, a un tocco di distanza.
const ROWS = [
  { id: "finanze", label: "Soldi", sub: "Spese, budget, debiti e mercati", Icon: IconPulse },
  { id: "universita", label: "Università", sub: "Corsi, esami e appunti", Icon: IconBook },
  { id: "incarichi", label: "Incarichi", sub: `Ricerche e avvisi che ${APP.nome} tiene d'occhio`, Icon: IconTarget },
  { id: "news", label: "News", sub: "Generali, i tuoi interessi, tecnologia e AI", Icon: IconNews },
  { id: "notifiche", label: "Notifiche", sub: "Cosa conta adesso e cosa è arrivato", Icon: IconBell },
  { id: "agenti", label: "Agenti", sub: "Chi risponde alle tue domande e cosa fa", Icon: IconSparkles },
  { id: "review", label: "Review", sub: "La settimana in numeri", Icon: IconClipboardCheck },
  { id: "settings", label: "Impostazioni", sub: "Profilo, notifiche, collegamenti e dati", Icon: IconSettings },
];

// L'indice di Altro in gruppi, come le Impostazioni di iOS (5 dic 2026, struttura in stile Apple: "Altro" non è più uno
// sgabuzzino di voci in fila ma un indice ordinato). Una voce che non c'è (profilo o terzo posto della barra) non compare;
// un gruppo vuoto non compare.
const GRUPPI = [
  { id: "sezioni", titolo: "Le tue sezioni", ids: ["finanze", "universita", "review"] },
  { id: "avvisi", titolo: "Notizie e avvisi", ids: ["notifiche", "news"] },
  { id: "jarvis", titolo: `${APP.nome} al lavoro`, ids: ["incarichi", "agenti"] },
  { id: "impostazioni", titolo: "Impostazioni", ids: ["settings"] },
];

export default function ScreenAltro({ active, available, onChangeScreen }) {
  const tab = useTabScelta();
  // Soldi compare qui solo se al suo posto nella barra c'è un'altra schermata; quella scelta per la barra non si ripete qui
  const rows = ROWS.filter((r) => (r.id === "settings" || available.includes(r.id)) && r.id !== tab && (r.id !== TAB_DI_SERIE || tab !== TAB_DI_SERIE));
  const scelte = ROWS.filter((r) => r.id !== "settings" && available.includes(r.id));
  return (
    <section id="screen-altro" className={`screen${active ? " active" : ""}`}>
      {haFunzione("titoli") ? <TitoloGrande>Altro</TitoloGrande> : (
        <div className="screen-header">
          <span className="screen-header-eyebrow">Il resto</span>
          <h2>Altro</h2>
        </div>
      )}
      {(haFunzione("titoli") ? GRUPPI : [{ id: "impostazioni", titolo: null, ids: ROWS.map((r) => r.id) }]).map((g) => {
        const voci = rows.filter((r) => g.ids.includes(r.id)).sort((a, b) => g.ids.indexOf(a.id) - g.ids.indexOf(b.id));
        if (!voci.length && g.id !== "impostazioni") return null;
        return (
          <div className="altro-gruppo" key={g.id}>
            {g.titolo && <h3 className="altro-gruppo-titolo">{g.titolo}</h3>}
            <div className="settings-rows" role="list">
              {voci.map((r) => (
                <button key={r.id} type="button" role="listitem" className="settings-row" data-voce={r.id} onClick={() => onChangeScreen(r.id)}>
                  <span className="settings-row-icon" aria-hidden="true"><r.Icon /></span>
                  <span className="settings-row-text">
                    <span className="settings-row-label">{r.label}</span>
                    <span className="settings-row-sub">{r.sub}</span>
                  </span>
                  <span className="settings-row-arrow" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
            {g.id === "impostazioni" && (
              <label className="altro-tab-scelta">
                <span>Nella barra in basso, al posto di Soldi</span>
                <select value={tab} onChange={(e) => scegliTab(e.target.value)} aria-label="Schermata al terzo posto della barra in basso">
                  {scelte.map((r) => <option key={r.id} value={r.id}>{r.id === TAB_DI_SERIE ? "Soldi (di serie)" : r.label}</option>)}
                </select>
              </label>
            )}
          </div>
        );
      })}
      {haFunzione("canale") && <CardCanale active={active} />}
    </section>
  );
}
