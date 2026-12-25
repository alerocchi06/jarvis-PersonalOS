"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import CardIncarichi from "./CardIncarichi";
import CardRicerche from "./CardRicerche";
import { haFunzione } from "@/lib/app";
import { fraseIncarichi } from "@/lib/incarichiFrase";
import TitoloGrande from "./TitoloGrande";

const CardCanale = dynamic(() => import("./CardCanale"), { ssr: false });

// Pagina a sé, raggiunta da una voce nella colonna laterale — solo
// desktop (vedi TopBar.js e app/page.js): su telefono "Incarichi" resta
// dentro Impostazioni, non c'è questa voce di navigazione lì.
// In cima una frase scritta da codice: cosa aspetta il tuo via libera e quante cose Jarvis tiene d'occhio.
export default function ScreenIncarichi({ active }) {
  const [stats, setStats] = useState({ osservati: 0, inAttesa: 0, pronto: false });
  const onStats = useCallback((s) => setStats(s), []);
  return (
    <section id="screen-incarichi" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Incarichi</TitoloGrande>
      <header className="corpo-testa">
        <h1 className="home-frase">{stats.pronto ? fraseIncarichi(stats) : " "}</h1>
      </header>
      <div className="grid incarichi-grid">
        <CardIncarichi grouped onStats={onStats} />
        <CardRicerche active={active} />
        {haFunzione("canale") && <div className="card c12 card-offerte"><CardCanale active={active} /></div>}
      </div>
    </section>
  );
}
