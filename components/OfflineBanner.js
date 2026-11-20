"use client";

import { useEffect, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";

// Offline vero (nov 2026): senza rete la striscia lo dice, e quello che scrivi (catture, compiti, abitudini, spese,
// umore) va in una coda nel telefono e parte da solo appena la rete torna (la coda e la cache stanno nel service worker,
// public/sw.js). La striscia conta quante cose aspettano; quando la coda si svuota, le schede si rileggono.
// Solo lato browser: nessuna chiamata di rete, nessun costo.
function alSw(msg) {
  try { navigator.serviceWorker?.controller?.postMessage(msg); } catch {}
}

export default function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const [inCoda, setInCoda] = useState(0);

  useEffect(() => {
    const update = () => { setOffline(!navigator.onLine); if (navigator.onLine) alSw({ tipo: "coda-riprova" }); };
    update();
    alSw({ tipo: "coda-chiedi" });
    function dalSw(e) {
      if (e.data?.tipo !== "coda") return;
      setInCoda(e.data.n || 0);
      if (e.data.svuotata) notifyCapture();
    }
    navigator.serviceWorker?.addEventListener("message", dalSw);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", dalSw);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (offline) {
    return (
      <div className="offline-banner" role="status">
        Senza rete — vedi gli ultimi dati scaricati; quello che scrivi resta nel telefono e parte appena torna la rete{inCoda > 0 ? ` (${inCoda} in attesa)` : ""}.
      </div>
    );
  }
  if (inCoda > 0) {
    return <div className="offline-banner" role="status">Invio {inCoda === 1 ? "1 cosa scritta" : `${inCoda} cose scritte`} senza rete…</div>;
  }
  return null;
}
