"use client";

import { useEffect, useRef, useState } from "react";

// Chiavi già "animate almeno una volta" in questa sessione della pagina —
// fuori da React apposta, sopravvive ai remount (le sezioni della Home su
// telefono si rimontano da zero ad ogni cambio scheda Calendario/Salute/
// Finanza) ma torna vuoto a un vero ricaricamento della pagina, che è
// esattamente il momento in cui rivedere il conteggio dall'inizio ha senso.
const animatedOnceKeys = new Set();

// Un numero che si aggiorna da solo (patrimonio, striscia di giorni) sembra
// vivo solo se si vede muovere verso il nuovo valore — sostituirlo di
// colpo in un fotogramma è indistinguibile da un sito statico che ha solo
// ricaricato la pagina. Anima dal valore precedente a quello nuovo ogni
// volta che cambia, non da zero ogni volta — altrimenti ogni giro di
// useAutoRefresh (anche a valore invariato non deve mai succedere, ma
// invariato è il caso comune) farebbe ripartire l'animazione a vuoto.
// Rispetta prefers-reduced-motion: salta dritto al valore finale.
//
// `animateKey`: senza, il primo valore vero che arriva (dal segnaposto
// iniziale) anima sempre — su un componente che si rimonta spesso (vedi
// sopra) questo faceva ripartire il conteggio da zero ad ogni rimontaggio,
// sembrava un numero che salta a caso invece di un patrimonio stabile.
// Con una chiave, il conteggio "dall'inizio" si vede solo la prima volta
// per quella chiave in tutta la sessione — un rimontaggio successivo
// scatta dritto al valore, i cambiamenti veri continuano ad animare.
export function useCountUp(value, { duration = 700, animateKey } = {}) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef(null);

  useEffect(() => {
    if (typeof value !== "number" || Number.isNaN(value)) {
      setDisplay(value);
      return undefined;
    }
    if (fromRef.current === value) return undefined;

    const alreadyIntroduced = animateKey != null && animatedOnceKeys.has(animateKey);
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (alreadyIntroduced || reduceMotion) {
      fromRef.current = value;
      setDisplay(value);
      if (animateKey != null) animatedOnceKeys.add(animateKey);
      return undefined;
    }

    const from = fromRef.current;
    const start = performance.now();
    if (animateKey != null) animatedOnceKeys.add(animateKey);

    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (value - from) * eased);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration, animateKey]);

  return display;
}
