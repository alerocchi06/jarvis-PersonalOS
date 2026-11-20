"use client";

import { useEffect } from "react";
import { haFunzione } from "@/lib/app";

// Modalità aereo: dopo l'apertura, quando il telefono è fermo, si scaricano in silenzio tutte le schermate (il loro codice si
// carica solo quando le apri) e si manda al service worker (public/sw.js) l'elenco di ciò che serve: file di codice, stili, font e
// gli ultimi dati. I dati si rinfrescano al massimo ogni due ore (una ventina di letture piccole), il codice solo se manca.
// Nessuna AI, nessun costo: solo letture normali. Senza rete non fa niente.
const DATI = [
  "/api/profile", "/api/profile?light=1", "/api/tasks", "/api/habits", "/api/habits/history", "/api/calendar", "/api/expenses",
  "/api/nutrition", "/api/health", "/api/goals", "/api/people", "/api/debts", "/api/finance", "/api/medicines", "/api/streak", "/api/today-summary",
  "/api/memoria", "/api/review/week", "/api/missioni", "/api/sport", "/api/notifiche",
  ...(haFunzione("f1") ? ["/api/f1"] : []), ...(haFunzione("mercati") ? ["/api/markets"] : []), ...(haFunzione("canale") ? ["/api/offerte"] : []),
];
const ORE = 2 * 60 * 60 * 1000;

export default function OfflinePrecarica() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let fermo = false;
    const parti = async () => {
      if (fermo || !navigator.onLine) return;
      await Promise.allSettled([
        import("@/components/ScreenCRM"), import("@/components/ScreenUniversita"), import("@/components/ScreenFinanze"),
        import("@/components/ScreenCorpo"), import("@/components/ScreenAltro"), import("@/components/ScreenReview"),
        import("@/components/ScreenSettings"), import("@/components/ScreenIncarichi"), import("@/components/ScreenNotifiche"),
        import("@/components/ScreenAgenti"), import("@/components/JarvisMode"),
      ]);
      const file = new Set();
      for (const e of performance.getEntriesByType("resource")) {
        try { const u = new URL(e.name); if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) file.add(u.pathname + u.search); } catch {}
      }
      document.querySelectorAll("script[src], link[href]").forEach((n) => {
        try { const u = new URL(n.src || n.href); if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) file.add(u.pathname + u.search); } catch {}
      });
      let dati = [];
      try {
        const ultimo = Number(localStorage.getItem("jarvis:precarica") || 0);
        if (Date.now() - ultimo > ORE) { dati = DATI; localStorage.setItem("jarvis:precarica", String(Date.now())); }
      } catch { dati = DATI; }
      const reg = await navigator.serviceWorker.ready;
      reg.active?.postMessage({ tipo: "precarica", file: [...file], dati });
    };
    const avvia = () => { const t = setTimeout(parti, 5000); return () => clearTimeout(t); };
    let annulla = () => {};
    if (document.readyState === "complete") annulla = avvia();
    else { const f = () => { annulla = avvia(); }; window.addEventListener("load", f, { once: true }); annulla = () => window.removeEventListener("load", f); }
    return () => { fermo = true; annulla(); };
  }, []);
  return null;
}
