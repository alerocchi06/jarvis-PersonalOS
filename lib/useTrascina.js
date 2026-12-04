"use client";

// Trascina e rilascia, uguale col mouse e col dito. Lo usano il calendario del piano di studio (voci da un giorno all'altro) e
// "La tua giornata" (voci di studio negli orari liberi).
//
// - Mouse: API nativa Drag and Drop (draggable, dragover, drop).
// - Dito: su iPhone l'API nativa non è affidabile, quindi Pointer Events: si tiene premuto un attimo (così un dito che scorre la
//   pagina non trascina niente per sbaglio), poi la voce segue il dito come una "copia fantasma" e la zona sotto il dito si
//   accende. Vicino ai bordi dello schermo la pagina scorre da sola.
//
// Uso:
//   const t = useTrascina({ valuta: (dato, zona) => true | "motivo", rilascia: (dato, zona) => ... });
//   <button {...t.sorgente(dato)} />                        // ciò che si trascina
//   <div {...t.zona("id", dati)} className={t.classe("id")} />   // dove si rilascia
// Durante il trascinamento tutte le zone hanno la classe "dz-attiva"; quella sotto il cursore "dz-sopra" più "dz-ok" o "dz-no"
// (con il motivo in data-motivo); dopo il rilascio, per un attimo, "dz-esito-ok" o "dz-esito-no".
import { useEffect, useRef, useState } from "react";

const ATTESA_TOCCO_MS = 220;    // quanto tenere premuto col dito prima che parta il trascinamento
const TOLLERANZA_PX = 8;        // un dito che si muove di più prima dell'attesa sta scorrendo la pagina
const BORDO_PX = 70;            // vicino al bordo alto o basso la pagina scorre da sola

export function useTrascina({ valuta, rilascia }) {
  const [trascinato, setTrascinato] = useState(null);
  const [sopra, setSopra] = useState(null);
  const [esito, setEsito] = useState(null);       // { id, ok, motivo } subito dopo il rilascio
  const [dito, setDito] = useState(false);        // schermo touch: niente draggable nativo (su iPhone farebbe a gara col nostro)
  const zone = useRef(new Map());                 // id → dati della zona (aggiornati a ogni disegno)
  const stato = useRef({ dato: null, sopra: null });
  const tocco = useRef(null);
  const timerEsito = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia("(hover: none) and (pointer: coarse)");
    const su = () => setDito(mq.matches);
    su();
    mq.addEventListener("change", su);
    return () => { mq.removeEventListener("change", su); clearTimeout(timerEsito.current); tocco.current?.pulisci(); };
  }, []);

  const metti = (dato, id) => { stato.current = { dato, sopra: id }; setTrascinato(dato); setSopra(id); };
  const fine = () => metti(null, null);
  const giudica = (dato, id) => { const z = zone.current.get(id); return dato && z ? valuta(dato, z) : "Qui no"; };

  // il rilascio: se la zona va bene parte `rilascia`, in ogni caso la zona mostra per un attimo com'è andata
  function lascia(dato, id) {
    if (dato && id && zone.current.has(id)) {
      const v = giudica(dato, id);
      setEsito({ id, ok: v === true, motivo: v === true ? "" : v });
      clearTimeout(timerEsito.current);
      timerEsito.current = setTimeout(() => setEsito(null), 1400);
      if (v === true) rilascia(dato, zone.current.get(id));
    }
    fine();
  }

  // ---- dito: tieni premuto, trascina, lascia
  function avviaTocco(e, dato) {
    if (e.pointerType === "mouse" || e.button > 0) return;
    const el = e.currentTarget;
    const t = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, attivo: false, fantasma: null, scorri: null, timer: null };
    const trovaZona = () => document.elementFromPoint(t.x, t.y)?.closest("[data-zona]")?.getAttribute("data-zona") || null;
    const parti = () => {
      t.attivo = true;
      const r = el.getBoundingClientRect();
      const f = el.cloneNode(true);
      f.classList.add("dz-fantasma");
      // la copia è al massimo larga 240 px e si tiene col dito vicino al suo bordo sinistro, così non esce dallo schermo
      const w = Math.min(r.width, 240);
      Object.assign(f.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${w}px`, pointerEvents: "none", zIndex: 1000, margin: 0, overflow: "hidden" });
      t.dx = Math.min(t.x - r.left, w * 0.25); t.dy = t.y - r.top;
      document.body.appendChild(f);
      t.fantasma = f;
      navigator.vibrate?.(10);
      metti(dato, trovaZona());
      // vicino ai bordi la pagina scorre da sola (con il dito fermo sul bordo, continua a scorrere)
      t.scorri = setInterval(() => {
        const passo = t.y < BORDO_PX ? -12 : t.y > window.innerHeight - BORDO_PX ? 12 : 0;
        if (passo) { window.scrollBy(0, passo); stato.current.sopra = trovaZona(); setSopra(stato.current.sopra); }
      }, 16);
    };
    const muovi = (ev) => {
      t.x = ev.clientX; t.y = ev.clientY;
      if (!t.attivo) { if (Math.hypot(t.x - t.x0, t.y - t.y0) > TOLLERANZA_PX) pulisci(); return; }
      // la copia resta dentro lo schermo anche col dito vicino al bordo
      t.fantasma.style.left = `${Math.max(4, Math.min(t.x - t.dx, window.innerWidth - t.fantasma.offsetWidth - 4))}px`;
      t.fantasma.style.top = `${t.y - t.dy}px`;
      const id = trovaZona();
      if (id !== stato.current.sopra) { stato.current.sopra = id; setSopra(id); }
    };
    const blocca = (ev) => { if (t.attivo) ev.preventDefault(); };          // durante il trascinamento la pagina non scorre col dito
    const togliClic = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; // il dito che si alza non deve anche "toccare" la voce
    const su = () => {
      if (t.attivo) {
        lascia(dato, stato.current.sopra);
        window.addEventListener("click", togliClic, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", togliClic, { capture: true }), 400);
      }
      pulisci();
    };
    // il telefono ha interrotto il gesto (una chiamata, la pagina che scorre...): la voce torna dov'era, niente rilascio
    const annulla = () => pulisci();
    const pulisci = () => {
      clearTimeout(t.timer); clearInterval(t.scorri);
      t.fantasma?.remove();
      window.removeEventListener("pointermove", muovi);
      window.removeEventListener("pointerup", su);
      window.removeEventListener("pointercancel", annulla);
      window.removeEventListener("touchmove", blocca);
      if (t.attivo) fine();
      tocco.current = null;
    };
    t.pulisci = pulisci;
    tocco.current?.pulisci();
    tocco.current = t;
    t.timer = setTimeout(parti, ATTESA_TOCCO_MS);
    window.addEventListener("pointermove", muovi);
    window.addEventListener("pointerup", su);
    window.addEventListener("pointercancel", annulla);
    window.addEventListener("touchmove", blocca, { passive: false });
  }

  return {
    trascinato,
    sopra,
    // i dati della zona sotto il cursore (per un'anteprima di cosa succederebbe lasciando lì)
    datiSopra: sopra ? zone.current.get(sopra) || null : null,
    // ciò che si trascina
    sorgente: (dato) => ({
      "data-trascinabile": "",
      draggable: !dito,
      onDragStart: (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "jarvis"); metti(dato, null); },
      onDragEnd: fine,
      onPointerDown: (e) => avviaTocco(e, dato),
      onContextMenu: (e) => { if (dito) e.preventDefault(); },
    }),
    // dove si rilascia
    zona: (id, dati) => {
      zone.current.set(id, dati);
      const v = trascinato && sopra === id ? giudica(trascinato, id) : null;
      return {
        "data-zona": id,
        "data-motivo": v && v !== true ? v : undefined,
        onDragOver: (e) => {
          if (!stato.current.dato) return;
          const ok = giudica(stato.current.dato, id) === true;
          e.preventDefault();
          e.dataTransfer.dropEffect = ok ? "move" : "none";
          if (stato.current.sopra !== id) { stato.current.sopra = id; setSopra(id); }
        },
        onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget) && stato.current.sopra === id) { stato.current.sopra = null; setSopra(null); } },
        onDrop: (e) => { e.preventDefault(); lascia(stato.current.dato, id); },
      };
    },
    // le classi della zona per il riscontro a vista
    classe: (id) => {
      let c = "";
      if (trascinato) c += " dz-attiva";
      if (trascinato && sopra === id) c += giudica(trascinato, id) === true ? " dz-sopra dz-ok" : " dz-sopra dz-no";
      if (esito?.id === id) c += esito.ok ? " dz-esito-ok" : " dz-esito-no";
      return c;
    },
    esito,
  };
}
