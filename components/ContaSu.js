"use client";

import { useEffect, useRef, useState } from "react";

// Un testo con dei numeri dentro ("14:30", "3", "1.250 kcal") che, quando compare o cambia, "scorre" da zero fino al valore.
// Senza animazioni (impostazione del telefono) o senza numeri: il testo com'è.
export default function ContaSu({ valore, durata = 900 }) {
  const testo = String(valore ?? "");
  const [mostra, setMostra] = useState(testo);
  const prima = useRef(null);
  useEffect(() => {
    const numeri = [...testo.matchAll(/\d+/g)];
    let ridotto = false;
    try { ridotto = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch {}
    if (!numeri.length || ridotto || prima.current === testo) { setMostra(testo); return; }
    prima.current = testo;
    const inizio = performance.now();
    let id;
    const passo = (ora) => {
      const t = Math.min(1, (ora - inizio) / durata);
      const e = 1 - Math.pow(1 - t, 3);
      let i = 0;
      setMostra(testo.replace(/\d+/g, (n) => String(Math.round(Number(n) * e)).padStart(n.length, "0")));
      if (t < 1) id = requestAnimationFrame(passo); else setMostra(testo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [testo, durata]);
  return <>{mostra}</>;
}
