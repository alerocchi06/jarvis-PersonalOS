"use client";

import { useEffect, useState } from "react";

// true quando lo schermo è stretto (telefono). Parte da false (come il server) e si aggiorna subito dopo il primo disegno:
// il computer non vede mai nessuna differenza.
export function useTelefono(larghezza = 700) {
  const [tel, setTel] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia(`(max-width: ${larghezza}px)`);
    const on = () => setTel(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [larghezza]);
  return tel;
}
