"use client";

import CardNutrizione from "./CardNutrizione";
import TitoloGrande from "./TitoloGrande";
import CiboSettimana from "./CiboSettimana";

// Cibo come sezione sua (5 dic 2026, nuova struttura approvata sul prototipo): si usa più volte al giorno, quindi ha una scheda nella
// barra in basso invece di stare dentro Corpo. Dentro è la stessa scheda di sempre, con le sue tre viste (Oggi, Dieta, Spesa).
// Solo per i profili con la funzione "struttura2" (lib/app.js); gli altri continuano a trovarlo in Corpo.
export default function ScreenCibo({ active }) {
  return (
    <section id="screen-cibo" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Cibo</TitoloGrande>
      <CiboSettimana active={active} />
      <div className="grid corpo-grid">
        <CardNutrizione active={active} />
      </div>
    </section>
  );
}
