import React from "react";

/** Il contenitore radice di ogni schermata: fondo antracite, testo chiaro, font dell'app. Tutto quello che si disegna con Jarvis va dentro uno `Screen` — senza, i colori del tema (testo chiaro) cadono su fondo bianco e non si vedono. `theme="light"` per il tema chiaro. */
export function Screen({ theme, padded = true, children }) {
  return (
    <div className={`jv-screen${padded ? " jv-screen-padded" : ""}`} data-theme={theme === "light" ? "light" : undefined}>
      {children}
    </div>
  );
}
