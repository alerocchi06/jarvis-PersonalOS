"use client";

import { IconBell, IconBook, IconNews, IconClipboardCheck, IconSettings, IconSparkles, IconTarget } from "./icons";
import { APP, haFunzione } from "@/lib/app";
import CardCanale from "./CardCanale";

// Su telefono la barra in basso ha cinque posti: le schermate meno usate
// stanno qui, a un tocco di distanza.
const ROWS = [
  { id: "universita", label: "Università", sub: "Corsi, esami e appunti", Icon: IconBook },
  { id: "incarichi", label: "Incarichi", sub: `Ricerche e avvisi che ${APP.nome} tiene d'occhio`, Icon: IconTarget },
  { id: "news", label: "News", sub: "Generali, i tuoi interessi, tecnologia e AI", Icon: IconNews },
  { id: "notifiche", label: "Notifiche", sub: "Ricerche, incarichi e posta, col testo intero", Icon: IconBell },
  { id: "agenti", label: "Agenti", sub: "Chi risponde alle tue domande e cosa fa", Icon: IconSparkles },
  { id: "review", label: "Review", sub: "La settimana in numeri", Icon: IconClipboardCheck },
  { id: "settings", label: "Impostazioni", sub: "Profilo, notifiche, collegamenti e dati", Icon: IconSettings },
];

export default function ScreenAltro({ active, available, onChangeScreen }) {
  const rows = ROWS.filter((r) => r.id === "settings" || available.includes(r.id));
  return (
    <section id="screen-altro" className={`screen${active ? " active" : ""}`}>
      <div className="screen-header">
        <span className="screen-header-eyebrow">Il resto</span>
        <h2>Altro</h2>
      </div>
      <div className="settings-rows" role="list">
        {rows.map((r) => (
          <button key={r.id} type="button" role="listitem" className="settings-row" onClick={() => onChangeScreen(r.id)}>
            <span className="settings-row-icon" aria-hidden="true"><r.Icon /></span>
            <span className="settings-row-text">
              <span className="settings-row-label">{r.label}</span>
              <span className="settings-row-sub">{r.sub}</span>
            </span>
            <span className="settings-row-arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      {haFunzione("canale") && <CardCanale active={active} />}
    </section>
  );
}
