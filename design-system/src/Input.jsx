import React from "react";

/** Campo di testo con etichetta in maiuscoletto sopra. */
export function Input({ label, ...rest }) {
  return (
    <label className="jv-field">
      {label && <span className="jv-label">{label}</span>}
      <input className="jv-input" {...rest} />
    </label>
  );
}
