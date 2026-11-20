"use client";

import { useEffect, useRef, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";

// Tira giù dalla cima per aggiornare — come in ogni app nativa. L'app
// vive come icona sul telefono (standalone, vedi manifest.js): lì non
// c'è nessun pulsante "ricarica", e finora l'unico modo di forzare un
// aggiornamento era chiudere e riaprire. Il gesto lancia lo stesso
// evento di una cattura riuscita (notifyCapture), che fa rileggere a
// tutte le schede attive i loro dati: un giro solo, a richiesta esplicita
// dell'utente — nessuna chiamata in più in automatico.
//
// Solo dita (touchstart), quindi solo telefoni e tablet: col mouse c'è
// il ricaricamento del browser.
const THRESHOLD = 72;
const MAX_PULL = 110;

export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const refreshTimerRef = useRef(null);

  useEffect(() => {
    function onStart(e) {
      // Solo dalla cima della pagina, con un dito solo e nessun campo di
      // testo a fuoco (con la tastiera aperta il gesto non ha senso).
      if (refreshingRef.current || window.scrollY > 0 || e.touches.length !== 1) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      // Dentro un elenco che scorre per conto suo (orizzontale o
      // verticale) il gesto è suo, non nostro.
      if (e.target.closest?.("[data-no-pull], .modal, .sheet")) return;
      startYRef.current = e.touches[0].clientY;
    }
    function onMove(e) {
      if (startYRef.current === null) return;
      const dy = e.touches[0].clientY - startYRef.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current !== 0) { pullRef.current = 0; setPull(0); }
        // Il gesto è "sceso sotto zero" o la pagina si è mossa da sola
        // (rimbalzo elastico iOS) prima del touchend — non riarmarlo:
        // senza, restava "armato" con lo startYRef vecchio finché non
        // arrivava un touchend/touchcancel.
        startYRef.current = null;
        return;
      }
      // Resistenza crescente: i primi centimetri seguono il dito, poi
      // sempre meno — la sensazione di un elastico, non di un foglio.
      const eased = Math.min(MAX_PULL, dy * 0.55);
      pullRef.current = eased;
      setPull(eased);
    }
    function onEnd() {
      if (startYRef.current === null) return;
      startYRef.current = null;
      if (pullRef.current >= THRESHOLD) {
        refreshingRef.current = true;
        setRefreshing(true);
        notifyCapture();
        // Il giro di letture è veloce; l'anello resta un attimo in più
        // perché si capisca che è successo qualcosa.
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = setTimeout(() => {
          refreshingRef.current = false;
          setRefreshing(false);
          pullRef.current = 0;
          setPull(0);
        }, 900);
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    }
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
      clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const progress = Math.min(1, pull / THRESHOLD);
  const visible = pull > 4 || refreshing;
  return (
    <div
      className={`ptr${refreshing ? " ptr-refreshing" : ""}${visible ? " ptr-visible" : ""}`}
      style={{ "--ptr-y": `${refreshing ? THRESHOLD * 0.6 : pull * 0.6}px`, "--ptr-p": progress }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path className="ptr-arc" d="M12 3a9 9 0 1 1-6.36 2.64" pathLength="1" />
        <polyline className="ptr-head" points="3 3 5.64 5.64 3 8.3" transform="translate(0.7 0)" />
      </svg>
    </div>
  );
}
