"use client";

import { useEffect, useRef, useState } from "react";

// Il pallino "i" accanto al nome di un'impostazione — un tocco apre la
// spiegazione, un altro tocco (o un clic fuori, o Esc) la richiude. Prima
// quella spiegazione stava sempre scritta sotto ogni voce: su una lista
// lunga come Impostazioni diventava un muro di testo anche per chi le
// conosce già a memoria — come fa qualunque app, ora si vede solo a
// richiesta.
export default function InfoButton({ text, label }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onClickOutside(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    function onKeyDown(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span className="info-btn-wrap" ref={boxRef}>
      <button
        type="button"
        className="info-btn"
        aria-label={label ? `Info su ${label}` : "Informazioni"}
        aria-expanded={open}
        onClick={(e) => {
          // Dentro un <label> che avvolge anche il checkbox della voce —
          // senza queste due righe, toccare "i" toglierebbe/metterebbe
          // anche la spunta dell'impostazione, non solo aprire la nota.
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        i
      </button>
      {open && (
        <span className="info-popover" role="tooltip">
          {text}
        </span>
      )}
    </span>
  );
}
