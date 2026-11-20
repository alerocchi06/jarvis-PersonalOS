"use client";

import { useEffect } from "react";

// Su iPhone la tastiera NON restringe la finestra: un elemento
// `position: fixed; bottom: 0` resta ancorato al fondo della finestra
// intera — cioè SOTTO la tastiera — e Safari sposta l'inquadratura
// (visualViewport) per far vedere il campo in cui si scrive. Risultato:
// barra di cattura e tabbar "galleggiano" a metà schermo e la pagina
// salta (segnalato: "quando si apre la tastiera è tutto storto,
// ovunque"). Il meta viewport `interactive-widget=resizes-content`
// provato prima è ignorato da Safari (lo capisce solo Chrome/Android),
// quindi non risolveva niente. L'unica via su iOS è misurare: la parte
// di finestra che resta sotto l'inquadratura visibile è la tastiera.
// Esposta come variabile CSS --kb-inset sul <html> (px) e classe kb-open,
// così le barre si posizionano da CSS senza calcoli per componente.
//
// Sotto gli 80px non conta: in Safari (non a schermo intero) la barra
// degli indirizzi che si apre e chiude fa oscillare la misura di qualche
// decina di px, e non è una tastiera.
const MIN_KEYBOARD_PX = 80;

export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;

    function update() {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const open = inset >= MIN_KEYBOARD_PX;
      root.style.setProperty("--kb-inset", open ? `${inset}px` : "0px");
      root.classList.toggle("kb-open", open);
    }

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.style.removeProperty("--kb-inset");
      root.classList.remove("kb-open");
    };
  }, []);
}
