"use client";

import { useEffect, useRef, useState } from "react";

// Conferma a due tocchi (27 nov 2026), al posto di window.confirm: la finestra del browser su telefono e nei browser
// integrati può essere bloccata, e allora il pulsante non faceva niente. Stesso schema già usato nei Mercati: il primo
// tocco "arma" il pulsante (che mostra per esempio "Elimina?"), il secondo esegue; dopo 3 secondi si disarma da solo.
//
//   const conferma = useDueTocchi();
//   function elimina(id) { if (!conferma.chiedi(`ev-${id}`)) return; …elimina davvero… }
//   <button className={conferma.armato === `ev-${id}` ? "in-conferma" : ""}>{conferma.armato === `ev-${id}` ? "Elimina?" : "✕"}</button>
export function useDueTocchi(ms = 3000) {
  const [armato, setArmato] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** true = secondo tocco, si può procedere; false = primo tocco, il pulsante ora chiede conferma. */
  const armatoAlle = useRef(0);
  function chiedi(chiave) {
    if (armato === chiave) {
      // un doppio tocco "di getto" non è una conferma: il secondo tocco vale solo se arriva dopo aver visto la domanda
      if (performance.now() - armatoAlle.current < 400) return false;
      clearTimeout(timer.current);
      setArmato(null);
      return true;
    }
    clearTimeout(timer.current);
    armatoAlle.current = performance.now();
    setArmato(chiave);
    timer.current = setTimeout(() => setArmato((c) => (c === chiave ? null : c)), ms);
    return false;
  }

  return { armato, chiedi };
}
