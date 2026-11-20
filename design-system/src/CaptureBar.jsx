import React from "react";

/** La barra di cattura: puntino di stato, campo di testo, microfono e invio. `status`: idle | busy | listening. */
export function CaptureBar({ placeholder = "Scrivi o parla — es. «ho pagato 340 euro di commercialista»", value, onChange, onSend, status = "idle" }) {
  return (
    <div className="jv-capture">
      <span className={`jv-capture-dot${status === "busy" ? " busy" : ""}`} />
      <input type="text" placeholder={placeholder} value={value} onChange={onChange} />
      <button type="button" className={`jv-capture-btn${status === "listening" ? " listening" : ""}`} aria-label="Registra">🎙</button>
      <button type="button" className="jv-capture-btn send" aria-label="Invia" onClick={onSend}>➤</button>
    </div>
  );
}
