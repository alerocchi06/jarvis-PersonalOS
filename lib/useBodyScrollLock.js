"use client";

import { useEffect } from "react";

// Un popover/pannello a schermo intero (backdrop position:fixed) non
// blocca da solo lo scorrimento della pagina sotto — su iPhone, un dito
// che scorre SOPRA il popover fa scorrere il contenuto dietro "attraverso"
// di lui, il popover resta fermo: sembra un bug, non un dettaglio. Un solo
// hook condiviso invece di ripetere la stessa accortezza in ogni
// componente che apre un backdrop (CardDailyPlanner, ScreenCRM,
// ScreenUniversita) — un contatore, non un semplice booleano, perché due
// popover potenzialmente aperti in sequenza (raro, ma capita passando da
// uno all'altro) non si tolgano il blocco a vicenda allo smontaggio.
let lockCount = 0;
let previousOverflow = "";

export function useBodyScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    if (lockCount === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    lockCount += 1;
    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = previousOverflow;
      }
    };
  }, [locked]);
}
