"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import CardNutrizione from "./CardNutrizione";
import TitoloGrande from "./TitoloGrande";
import VitaScelta from "./VitaScelta";
const Pc3 = dynamic(() => import("./Pc3"), { ssr: false });
import { useIsMobile } from "@/lib/useIsMobile";
import { haFunzione } from "@/lib/app";
import { IconBook, IconFork, IconReceipt } from "./icons";

// Cibo come sezione sua (5 dic 2026, nuova struttura approvata sul prototipo): si usa più volte al giorno, quindi ha una scheda nella
// barra in basso invece di stare dentro Corpo. Dentro è la stessa scheda di sempre, con le sue tre viste (Diario, Dieta, Spesa).
// Solo per i profili con la funzione "struttura2" (lib/app.js); gli altri continuano a trovarlo in Corpo.
// Sul computer (6 dic 2026): le tre viste sono l'elenco a sinistra, la scelta a destra (components/Pc3.js); la scheda ascolta
// l'evento jarvis:cibo-vista e ricorda l'ultima vista in localStorage ("jarvis:cibo-vista").
const VOCI = [["oggi", "Diario", IconFork, "#e8622f"], ["dieta", "Dieta", IconBook, "#248a3d"], ["spesa", "Spesa", IconReceipt, "#3b6fd6"]];

export default function ScreenCibo({ active }) {
  const mobile = useIsMobile();
  const pc3 = haFunzione("struttura2") && mobile === false;
  const [vista, setVista] = useState("oggi");
  useEffect(() => {
    try { const s = localStorage.getItem("jarvis:cibo-vista"); if (s === "dieta" || s === "spesa") setVista(s); } catch {}
  }, []);
  function scegli(id) {
    setVista(id);
    try { localStorage.setItem("jarvis:cibo-vista", id); } catch {}
    window.dispatchEvent(new CustomEvent("jarvis:cibo-vista", { detail: id }));
  }
  return (
    <section id="screen-cibo" className={`screen${active ? " active" : ""}`}>
      {/* (6 dic 2026) Cibo è la metà "Alimentazione" di Vita */}
      <TitoloGrande chi="cuoco">Vita</TitoloGrande>
      <VitaScelta attiva="cibo" />
      <Pc3 attivo={pc3} indice={pc3 && (
        <div className="corpo-righe" role="list" aria-label="Alimentazione">
          {VOCI.map(([id, nome, Icona, colore]) => (
            <button key={id} type="button" role="listitem" className={`corpo-riga${vista === id ? " scelta" : ""}`} onClick={() => scegli(id)}>
              <span className="corpo-riga-icona" style={{ background: colore }} aria-hidden="true"><Icona /></span>
              <span className="corpo-riga-testo"><b>{nome}</b></span>
              <span className="corpo-riga-freccia" aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      )}>
        <div className="grid corpo-grid">
          <CardNutrizione active={active} />
        </div>
      </Pc3>
    </section>
  );
}
