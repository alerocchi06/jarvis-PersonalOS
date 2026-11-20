"use client";

import { useEffect, useState } from "react";

// Stessa soglia di ogni altra scelta desktop/mobile nell'app (i layout a
// due colonne, la tabbar in basso) — un solo posto dove sta scritta,
// usata sia da ScreenHome (schede impilate o affiancate) sia da TopBar
// (nav in alto o tabbar in basso).
// Parte da null ("non lo so ancora"), non da false: con false la Home
// disegnava per un istante il layout desktop anche sul telefono — sette
// schede montate, sette letture partite, poi tutto smontato e rifatto in
// versione mobile. Un fotogramma vuoto in più (coperto dalla schermata
// d'apertura) costa niente; quelle letture buttate costavano banda e
// scatti a ogni apertura.
export function useIsMobile() {
  const [isMobile, setIsMobile] = useState(null);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    setIsMobile(mq.matches);
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}
