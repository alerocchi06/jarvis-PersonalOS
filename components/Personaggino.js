"use client";

import { useEffect, useRef } from "react";
import { ritrattoRects } from "@/lib/casaDraw";

// Il personaggino pixel accanto al titolo di una sezione (5 dic 2026, nuova struttura come il prototipo): lo stesso abitante
// della casa che lavora su quella sezione (Task = il pianificatore, Soldi = il finanziere, Corpo = il medico; Cibo = un cuoco).
// Fermo, disegnato una volta sola in un canvas da 11 x 18 pixel ingranditi senza sfocare. Solo decorazione: aria-hidden.
export default function Personaggino({ chi }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 11, 18);
    for (const [x, y, w, h, c] of ritrattoRects(chi)) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  }, [chi]);
  return <canvas ref={ref} className="personaggino" width="11" height="18" aria-hidden="true" />;
}
