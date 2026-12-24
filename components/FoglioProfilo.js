"use client";

import { useEffect, useRef, useState } from "react";
import { IconNews, IconSettings, IconEyeOff, IconTarget } from "./icons";
import { APP } from "@/lib/app";

// Il foglio del profilo (5 dic 2026, nuova struttura approvata sul prototipo): sul telefono prende il posto della scheda "Altro", dell'occhio
// e dell'ingranaggio. Si apre dal cerchio con l'iniziale in alto a destra e sale dal basso; si chiude toccando fuori, con la maniglia o Esc.
// Le voci che il profilo non ha non compaiono (available = le schermate di questa app).
// (23 dic 2026) Incarichi ("Tieni d'occhio", ricerche e azioni) aggiunto qui accanto a News così è raggiungibile subito anche da telefono.
const GRUPPI = [
  [
    { id: "incarichi", label: "Incarichi", Icon: IconTarget, colore: "#ff9500" },
    { id: "news", label: "News", Icon: IconNews, colore: "#c93400" },
  ],
];

export default function FoglioProfilo({ aperto, onClose, onChangeScreen, available, nome, iniziali, privacyOn, onTogglePrivacy, onEsci = null }) {
  const touchStartY = useRef(null);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    if (!aperto) return undefined;
    setDragY(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", esc);
    };
  }, [aperto, onClose]);

  function onTouchStart(e) {
    if (e.currentTarget.scrollTop > 0) return;
    touchStartY.current = e.touches?.[0]?.clientY ?? null;
  }
  function onTouchMove(e) {
    if (touchStartY.current == null) return;
    const dy = (e.touches?.[0]?.clientY ?? 0) - touchStartY.current;
    if (dy > 0) setDragY(Math.min(dy, 220));
  }
  function onTouchEnd() {
    if (touchStartY.current == null) return;
    touchStartY.current = null;
    if (dragY > 65) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  }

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
      <div
        className="foglio-profilo-carta"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
      >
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
