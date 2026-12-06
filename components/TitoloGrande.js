"use client";

import { haFunzione } from "@/lib/app";
import Personaggino from "./Personaggino";

// Il titolo grande di iOS (5 dic 2026, struttura in stile Apple): il nome della sezione in cima alla schermata ("Oggi", "Task",
// "Soldi"…), con la frase di Jarvis subito sotto. Quando scorrendo esce dallo schermo, la barra in alto mostra lo stesso nome
// in piccolo (TopBar.js, classe .titolo-grande). Solo per i profili con la funzione "titoli" (lib/app.js): Profilo2 e Profilo3 no.
// Con la nuova struttura (struttura2) le sezioni della barra hanno accanto il loro personaggino pixel, come nel prototipo.
// aria-hidden: per un lettore di schermo il nome della sezione c'è già nella scheda selezionata della barra.
const CHI = { Task: "pianificatore", Cibo: "cuoco", Soldi: "finanze", Corpo: "salute", "Università": "universita" };

export default function TitoloGrande({ children, chi: chiScelto = null }) {
  if (!haFunzione("titoli")) return null;
  const chi = haFunzione("struttura2") ? chiScelto || (typeof children === "string" ? CHI[children] : null) : null;
  return <p className={`titolo-grande${chi ? " con-personaggino" : ""}`} aria-hidden="true">{chi && <Personaggino chi={chi} />}{children}</p>;
}
