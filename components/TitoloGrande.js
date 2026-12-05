"use client";

import { haFunzione } from "@/lib/app";

// Il titolo grande di iOS (5 dic 2026, struttura in stile Apple): il nome della sezione in cima alla schermata ("Oggi", "Task",
// "Soldi"…), con la frase di Jarvis subito sotto. Quando scorrendo esce dallo schermo, la barra in alto mostra lo stesso nome
// in piccolo (TopBar.js, classe .titolo-grande). Solo per i profili con la funzione "titoli" (lib/app.js): Profilo2 e Profilo3 no.
// aria-hidden: per un lettore di schermo il nome della sezione c'è già nella scheda selezionata della barra.
export default function TitoloGrande({ children }) {
  if (!haFunzione("titoli")) return null;
  return <p className="titolo-grande" aria-hidden="true">{children}</p>;
}
