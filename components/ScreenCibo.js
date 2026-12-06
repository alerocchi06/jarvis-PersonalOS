"use client";

import CardNutrizione from "./CardNutrizione";
import TitoloGrande from "./TitoloGrande";
import VitaScelta from "./VitaScelta";

// Cibo come sezione sua (5 dic 2026, nuova struttura approvata sul prototipo): si usa più volte al giorno, quindi ha una scheda nella
// barra in basso invece di stare dentro Corpo. Dentro è la stessa scheda di sempre, con le sue tre viste (Oggi, Dieta, Spesa).
// Solo per i profili con la funzione "struttura2" (lib/app.js); gli altri continuano a trovarlo in Corpo.
export default function ScreenCibo({ active }) {
  return (
    <section id="screen-cibo" className={`screen${active ? " active" : ""}`}>
      {/* (6 dic 2026) Cibo è la metà "Alimentazione" di Vita */}
      <TitoloGrande chi="cuoco">Vita</TitoloGrande>
      <VitaScelta attiva="cibo" />
      <div className="grid corpo-grid">
        <CardNutrizione active={active} />
      </div>
    </section>
  );
}
