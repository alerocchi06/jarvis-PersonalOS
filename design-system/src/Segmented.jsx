import React from "react";

/** Segmented control iOS: un cursore solo che scorre dietro la voce scelta. `options` = [{ id, label }]. */
export function Segmented({ options, value, onChange }) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className="jv-segmented" style={{ "--count": options.length, "--index": index }}>
      <div className="jv-segmented-thumb" />
      {options.map((o) => (
        <button key={o.id} type="button" className={o.id === value ? "active" : ""} onClick={() => onChange?.(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Interruttore a pillole per gruppi lunghi o scorrevoli («Per urgenza / Per persona…»). */
export function ViewSwitch({ options, value, onChange }) {
  return (
    <div className="jv-view-switch">
      {options.map((o) => (
        <button key={o.id} type="button" className={o.id === value ? "active" : ""} onClick={() => onChange?.(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
