"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import CardWelcome from "./CardWelcome";
import CardCalendario from "@/components/CardCalendario";
import CardDailyPlanner from "@/components/CardDailyPlanner";
import CardSport from "@/components/CardSport";
import Profilo2CircuitDecor from "./Profilo2CircuitDecor";
import { useIsMobile } from "@/lib/useIsMobile";
import { readHiddenCards } from "@/lib/hiddenCards";

// three.js (dentro Profilo2Orb) è di gran lunga il pezzo più pesante del
// bundle iniziale — non serve prima che la pagina sia interattiva, è solo
// l'anello animato. Caricarlo con next/dynamic lo sposta in un chunk a
// parte, scaricato dopo il resto: la pagina diventa utilizzabile prima,
// l'anello compare un istante dopo invece di bloccare tutto.
const Profilo2Orb = dynamic(() => import("./Profilo2Orb"), { ssr: false });

const ORB_KEY = "jarvis:orb2";
const ORB_EVENT = "jarvis:orb-mode";

export default function ScreenHome({ active, onOpenTask }) {
  const isMobile = useIsMobile();
  // Sport nascosta per un periodo (sosta estiva) — vedi lib/hiddenCards.js,
  // gestita da Impostazioni. Letta anche al cambio di scheda (evento
  // custom), non solo al montaggio: altrimenti nasconderla in Impostazioni
  // non si vedrebbe finché non si ricarica.
  const chaptersRef = useRef(null);
  const [hiddenCards, setHiddenCards] = useState([]);
  useEffect(() => {
    setHiddenCards(readHiddenCards());
    function onChange() { setHiddenCards(readHiddenCards()); }
    window.addEventListener("jarvis:hidden-cards", onChange);
    return () => window.removeEventListener("jarvis:hidden-cards", onChange);
  }, []);
  // ScreenHome resta montata fin dal primo istante (le 5 schermate
  // condividono lo stesso scroll, vedi page.js) — senza questo, il
  // pacchetto di three.js (di gran lunga il più pesante) partiva a
  // scaricare nello stesso preciso istante delle chiamate ai dati veri
  // (profilo, calendario, task...), facendogli concorrenza per la stessa
  // banda proprio nei secondi più critici dell'apertura, specie da rete
  // mobile. L'anello è decorativo: può permettersi di iniziare a scaricare
  // un istante dopo, quando il thread principale è libero, lasciando che
  // i dati veri vincano quella corsa. requestIdleCallback ha un timeout di
  // sicurezza — non deve mai restare a lungo in attesa se il thread resta
  // occupato.
  const [orbReady, setOrbReady] = useState(false);
  // L'anello 3D è la cosa più pesante da disegnare: automatico (si spegne da
  // solo se il computer fa meno di 20 fotogrammi al secondo, in tre
  // aperture diverse: sotto i 40 non basta, un Mac a batteria o in
  // risparmio energia gira a 30 anche con l'anello che va benissimo), sempre acceso o spento — si sceglie in Impostazioni.
  const [orbMode, setOrbMode] = useState("auto");
  useEffect(() => {
    try {
      const v = localStorage.getItem(ORB_KEY);
      if (v === "on" || v === "off") setOrbMode(v);
    } catch {}
    function onChange(e) {
      const v = e.detail;
      setOrbMode(v === "on" || v === "off" ? v : "auto");
    }
    window.addEventListener(ORB_EVENT, onChange);
    return () => window.removeEventListener(ORB_EVENT, onChange);
  }, []);
  const orbShown = orbReady && orbMode !== "off";
  useEffect(() => {
    if (!orbShown || orbMode !== "auto" || !active) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      let frames = 0;
      let hidden = false;
      const start = performance.now();
      function tick() {
        if (cancelled) return;
        if (document.visibilityState !== "visible") hidden = true;
        frames += 1;
        const elapsed = performance.now() - start;
        if (elapsed < 3000) {
          requestAnimationFrame(tick);
          return;
        }
        if (hidden) return;
        const fps = frames / (elapsed / 1000);
        try {
          if (fps < 20) {
            const slow = Number(localStorage.getItem(ORB_KEY + "-lento") || 0) + 1;
            if (slow >= 3) {
              localStorage.setItem(ORB_KEY, "off");
              setOrbMode("off");
            } else {
              localStorage.setItem(ORB_KEY + "-lento", String(slow));
            }
          } else {
            localStorage.removeItem(ORB_KEY + "-lento");
          }
        } catch {}
      }
      requestAnimationFrame(tick);
    }, 3000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orbShown, orbMode, active]);
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setOrbReady(true), { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(() => setOrbReady(true), 300);
    return () => clearTimeout(id);
  }, []);

  // Il browser può togliere il contesto WebGL dell'anello dopo che resta a
  // lungo in background (segnalato dall'utente: "dopo un po' che è aperto
  // non spunta più Jarvis", stesso motore su Profilo2) — Profilo2Orb se ne
  // accorge e lo segnala qui invece di provare a ripararsi da sé (Three.js
  // non supporta un ripristino in-place pulito). Una chiave diversa forza
  // React a smontare e rimontare il componente da zero, con un contesto
  // nuovo.
  const [orbInstanceKey, setOrbInstanceKey] = useState(0);
  useEffect(() => {
    function handleOrbContextLost() {
      setOrbInstanceKey((k) => k + 1);
    }
    window.addEventListener("jarvis:orb-context-lost", handleOrbContextLost);
    return () => window.removeEventListener("jarvis:orb-context-lost", handleOrbContextLost);
  }, []);

  // I "capitoli" sotto il saluto compaiono uno alla volta mentre si
  // scorre e SPARISCONO di nuovo quando si passa oltre (non solo
  // un'entrata, anche un'uscita) — "in-view" si aggiunge e si toglie ad
  // ogni cambio di intersezione, così una sola scena alla volta resta
  // davvero visibile invece di accumularsi tutte sopra la successiva.
  // Riparte ogni volta che la Home torna attiva perché gli elementi
  // escono dal DOM quando un'altra schermata è quella mostrata.
  useEffect(() => {
    if (!active || isMobile) return;
    // Dove il browser sa legare un'animazione CSS alla posizione di scroll
    // (animation-timeline: view(), vedi globals.css) quella lega il
    // fotogramma esatto invece di scattare a una soglia — più fedele
    // all'idea di scrollytelling. Qui non c'è niente da fare: se non lo
    // aggiungiamo, i due meccanismi finirebbero per contendersi le stesse
    // proprietà (opacity/transform) sullo stesso elemento.
    if (typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: view()")) return;
    const els = [...(chaptersRef.current?.querySelectorAll(".home-chapter") || [])];
    if (els.length === 0) return;
    // "pending-reveal" (che nasconde) lo aggiunge solo questo effetto,
    // subito prima di osservare — se per qualunque motivo l'osservatore
    // non dovesse mai scattare (JS bloccato, un browser che non supporta
    // IntersectionObserver), i capitoli restano visibili di default
    // invece di sparire per sempre: la comparsa è un miglioramento, mai
    // una condizione per riuscire a vedere il contenuto.
    els.forEach((el) => el.classList.add("pending-reveal"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle("in-view", entry.isIntersecting);
        }
      },
      { threshold: 0.18 }
    );
    els.forEach((el) => io.observe(el));

    // Il saluto d'apertura segue la stessa idea ma al contrario: è già
    // visibile al primo sguardo (niente "pending-reveal" che lo
    // nasconderebbe per un istante appena la pagina si carica), e sparisce
    // solo quando si scorre oltre verso il primo capitolo.
    const hero = chaptersRef.current?.querySelector(".home-orbit-hero");
    let heroIo;
    if (hero) {
      heroIo = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            hero.classList.toggle("hero-faded", !entry.isIntersecting);
          }
        },
        { threshold: 0.12 }
      );
      heroIo.observe(hero);
    }

    return () => {
      io.disconnect();
      heroIo?.disconnect();
    };
  }, [active, isMobile]);

  // Finché non si sa se è telefono o desktop non si monta niente (vedi
  // lib/useIsMobile.js).
  if (isMobile === null) {
    return <section id="screen-home" className={`screen${active ? " active" : ""}`} />;
  }

  return (
    <section id="screen-home" className={`screen${active ? " active" : ""}`}>
      {!isMobile && (
        <>
          <Profilo2CircuitDecor side="left" />
          <Profilo2CircuitDecor side="right" />
        </>
      )}
      {/* Settimo tentativo di layout (vedi la nota in globals.css per la
          storia completa: i primi sei sono stati tutti scartati). Non più
          singole schede in fila ma pochi "capitoli" a piena altezza, ognuno
          con un titolo enorme e poco altro testo, che compaiono uno alla
          volta mentre si scorre invece di essere già tutti visibili — la
          stessa idea di rolex.com (mai il sito stesso, che non riprodurrei:
          foto e loro marchio restano loro), applicata con gli elementi di
          Profilo2. Il primo sguardo resta quasi solo il saluto e l'anello. */}
      {!isMobile && (
        <div className="home-orbit" ref={chaptersRef}>
          <div className="home-orbit-hero">
            <CardWelcome onOpenTask={onOpenTask} active={active} />
            <div className="home-orbit-center">
              {orbShown ? <Profilo2Orb key={orbInstanceKey} /> : orbMode === "off" ? <div className="orb-static" aria-hidden="true" /> : null}
            </div>
            <div className="home-scroll-hint" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>
          </div>

          <div className="home-chapter home-oggi-chapter">
            <div className="home-chapter-title">
              <span className="home-chapter-eyebrow">Cosa succede</span>
              <h2>Oggi</h2>
            </div>
            <div className="home-oggi-main">
              <CardDailyPlanner active={active} onOpenTask={onOpenTask} />
              <CardCalendario active={active} />
            </div>
            <div className="home-oggi-side">
              {!hiddenCards.includes("sport") && <CardSport active={active} />}
            </div>
          </div>

        </div>
      )}

      {isMobile && (
        <>
          <div className="grid">
            <CardWelcome onOpenTask={onOpenTask} active={active} />
          </div>
          <div className="profilo2-orb-mobile-wrap">
            {orbShown ? <Profilo2Orb key={orbInstanceKey} /> : orbMode === "off" ? <div className="orb-static" aria-hidden="true" /> : null}
          </div>
        </>
      )}

      {isMobile && (
        <div className="grid home-section">
          <CardDailyPlanner active={active} onOpenTask={onOpenTask} />
          <CardCalendario active={active} />
          {!hiddenCards.includes("sport") && <CardSport active={active} />}
        </div>
      )}

    </section>
  );
}
