"use client";

import { useEffect } from "react";
import { IconNews, IconSettings, IconEyeOff } from "./icons";
import { APP } from "@/lib/app";

// Il foglio del profilo (5 dic 2026, nuova struttura approvata sul prototipo): sul telefono prende il posto della scheda "Altro", dell'occhio
// e dell'ingranaggio. Si apre dal cerchio con l'iniziale in alto a destra e sale dal basso; si chiude toccando fuori, con la maniglia o Esc.
// Le voci che il profilo non ha non compaiono (available = le schermate di questa app).
// (6 dic 2026, barra scelta dall'utente: Oggi · Task · Uni · Soldi · Vita) nel profilo restano solo le News, il nascondi-soldi e le
// Impostazioni: Calendario e Notifiche sono in alto su Oggi, Università e Review in Uni, Incarichi e Agenti nella Modalità Jarvis (✦).
const GRUPPI = [
  [
    { id: "news", label: "News", Icon: IconNews, colore: "#c93400" },
  ],
];

export default function FoglioProfilo({ aperto, onClose, onChangeScreen, available, nome, iniziali, privacyOn, onTogglePrivacy, onEsci = null }) {
  useEffect(() => {
    if (!aperto) return undefined;
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aperto, onClose]);

  function vai(id) {
    onClose();
    if (id === "calendario") {
      // il calendario vive in Oggi, nel foglio della giornata (5 dic 2026): ci si va e lo si apre
      onChangeScreen("home");
      setTimeout(() => window.dispatchEvent(new Event("jarvis:apri-giornata")), 150);
      return;
    }
    onChangeScreen(id);
  }

  if (!aperto) return null;
  return (
    <div className="foglio-profilo" role="dialog" aria-modal="true" aria-label="Profilo e altre sezioni" onClick={onClose}>
      <div className="foglio-profilo-carta" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="foglio-profilo-maniglia" onClick={onClose} aria-label="Chiudi"><span /></button>
        <div className="foglio-profilo-chi">
          <span className="foglio-profilo-avatar" aria-hidden="true">{iniziali}</span>
          <span><b>{nome || APP.nome}</b><small>Il tuo {APP.nome}</small></span>
        </div>
        {GRUPPI.map((g, i) => {
          const voci = g.filter((v) => v.id === "calendario" || available.includes(v.id));
          if (!voci.length) return null;
          return (
            <div className="foglio-profilo-gruppo" key={i} role="list">
              {voci.map((v) => (
                <button key={v.id} type="button" role="listitem" className="foglio-profilo-riga" onClick={() => vai(v.id)}>
                  <span className="foglio-profilo-icona" style={{ background: v.colore }} aria-hidden="true"><v.Icon /></span>
                  <span className="foglio-profilo-testo">{v.label}</span>
                  <span className="foglio-profilo-freccia" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          );
        })}
        <div className="foglio-profilo-gruppo" role="list">
          <label className="foglio-profilo-riga" role="listitem">
            <span className="foglio-profilo-icona" style={{ background: "#636366" }} aria-hidden="true"><IconEyeOff /></span>
            <span className="foglio-profilo-testo">Nascondi soldi e salute</span>
            <input type="checkbox" className="foglio-profilo-interruttore" checked={privacyOn} onChange={onTogglePrivacy} />
          </label>
          <button type="button" role="listitem" className="foglio-profilo-riga" onClick={() => vai("settings")}>
            <span className="foglio-profilo-icona" style={{ background: "#8e8e93" }} aria-hidden="true"><IconSettings /></span>
            <span className="foglio-profilo-testo">Impostazioni</span>
            <span className="foglio-profilo-freccia" aria-hidden="true">›</span>
          </button>
        </div>
        {/* (6 dic 2026) sul computer "Esci" stava nella barra laterale vecchia: ora sta qui, in fondo al profilo */}
        {onEsci && (
          <div className="foglio-profilo-gruppo" role="list">
            <button type="button" role="listitem" className="foglio-profilo-riga foglio-profilo-esci" onClick={onEsci}><span className="foglio-profilo-testo">Esci</span></button>
          </div>
        )}
      </div>
    </div>
  );
}
