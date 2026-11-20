import React from "react";

/** Interruttore stile iOS con titolo e descrizione (Impostazioni → Automazioni). */
export function Toggle({ label, body, checked, onChange }) {
  return (
    <label className="jv-toggle">
      <span>
        <span className="jv-toggle-label">{label}</span>
        {body && <span className="jv-toggle-body">{body}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={onChange} />
    </label>
  );
}
