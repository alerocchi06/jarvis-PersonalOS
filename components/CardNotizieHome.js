"use client";

import { useCallback, useEffect, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { scegliNotizie } from "@/lib/notizieHome";
import { quantoFa } from "@/lib/news";

// Le notizie in Home, UNA RIGA SOLA con la foto della notizia (5 dic 2026: la versione grande non piaceva, scelta "una riga sola";
// poi "voglio le foto": l'anteprima della notizia a sinistra, al posto dell'icona).
// I titoli più importanti (lib/notizieHome.js: la storia di cui parlano più giornali, poi gli interessi) passano uno alla volta,
// ogni 6 secondi; si ferma col dito o il mouse sopra, quando la Home non si vede e con "riduci movimento". Un tocco apre la
// notizia, "Tutte" la pagina News. Feed pubblici via /api/news, nessuna AI. Chi la usa: components/ScreenHome.js.
const OGNI_MS = 6000;

export default function CardNotizieHome({ active, onChangeScreen }) {
  const [sezioni, setSezioni] = useState(null);
  const [i, setI] = useState(0);
  const [fermo, setFermo] = useState(false);
  const carica = useCallback(() => cachedFetch("/api/news", { ttlMs: 10 * 60000 }).then((d) => setSezioni(d?.sezioni || [])).catch(() => setSezioni((s) => s || [])), []);
  useAutoRefresh(carica, 30 * 60000, active);

  const scelte = sezioni ? scegliNotizie(sezioni, Date.now()) : { apertura: null, altre: [] };
  const titoli = [scelte.apertura && { voce: scelte.apertura, etichetta: null }, ...scelte.altre].filter(Boolean);
  const n = titoli.length;

  useEffect(() => {
    if (!active || fermo || n < 2) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const id = setInterval(() => { if (!document.hidden) setI((x) => (x + 1) % n); }, OGNI_MS);
    return () => clearInterval(id);
  }, [active, fermo, n]);

  if (!n) return null;
  const { voce, etichetta } = titoli[i % n];
  return (
    <section className="card c12 home-notizie-riga" aria-label="Notizie" onPointerEnter={() => setFermo(true)} onPointerLeave={() => setFermo(false)} onFocus={() => setFermo(true)} onBlur={() => setFermo(false)}>
      {/* la foto della notizia (5 dic 2026: "voglio le foto"); senza foto resta l'icona. key: cambia con la notizia, così sfuma */}
      {voce.immagine
        ? <img key={voce.immagine} className="hnr-foto" src={voce.immagine} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
        : <span className="hnr-icona" aria-hidden="true">📰</span>}
      <a className="hnr-titolo" key={voce.link} href={voce.link} target="_blank" rel="noopener noreferrer" title={`${voce.titolo} — ${[voce.fonte, quantoFa(voce.quando)].filter(Boolean).join(", ")}`}>
        {etichetta && etichetta !== "Prima pagina" && <span className="hnr-et">{etichetta}</span>}
        {voce.titolo}
      </a>
      <button type="button" className="hnr-tutte" onClick={() => onChangeScreen?.("news")}>Tutte ›</button>
    </section>
  );
}
