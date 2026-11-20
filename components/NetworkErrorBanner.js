"use client";

import { useEffect, useRef, useState } from "react";
import { FETCH_OUTCOME_EVENT } from "@/lib/fetchCache";

// Ogni scheda che legge con cachedFetch ignora da sola un fallimento suo
// (per scelta, vedi lib/fetchCache.js) — un intoppo isolato non deve far
// sparire il resto della pagina. Ma se più letture DIVERSE falliscono
// ravvicinate, non è più "una scheda sfortunata": è un problema vero (API
// giù, un deploy rotto, Supabase in difficoltà), e restava invisibile —
// ogni card mostrava semplicemente gli ultimi dati buoni, senza dire
// perché non si aggiornava più. Tre URL diversi falliti negli ultimi 20s
// bastano a dirlo; una lettura riuscita fa sparire l'avviso, il problema
// è passato.
const FAILURE_WINDOW_MS = 20000;
const FAILURE_THRESHOLD = 3;

export default function NetworkErrorBanner() {
  const [visible, setVisible] = useState(false);
  const failuresRef = useRef([]); // [{ url, at }]

  useEffect(() => {
    function onOutcome(e) {
      const { ok, url } = e.detail || {};
      const now = Date.now();
      if (ok) {
        failuresRef.current = [];
        setVisible(false);
        return;
      }
      failuresRef.current = failuresRef.current.filter((f) => now - f.at < FAILURE_WINDOW_MS);
      if (!failuresRef.current.some((f) => f.url === url)) {
        failuresRef.current.push({ url, at: now });
      }
      // Del tutto offline ci pensa già OfflineBanner (stessa striscia, in
      // cima allo schermo) — qui solo per il caso diverso: online, ma
      // qualcosa dietro non risponde.
      if (failuresRef.current.length >= FAILURE_THRESHOLD && navigator.onLine) setVisible(true);
    }
    window.addEventListener(FETCH_OUTCOME_EVENT, onOutcome);
    return () => window.removeEventListener(FETCH_OUTCOME_EVENT, onOutcome);
  }, []);

  if (!visible) return null;
  return (
    <div className="offline-banner" role="status">
      Qualcosa non risponde — vedi gli ultimi dati letti, riprovo da solo appena torna disponibile.
    </div>
  );
}
