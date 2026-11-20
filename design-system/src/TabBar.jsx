import React from "react";

/** Barra in fondo allo schermo del telefono. `items` = [{ id, label, icon, badge }]. */
export function TabBar({ items, value, onChange }) {
  return (
    <nav className="jv-tabbar">
      {items.map((it) => (
        <button key={it.id} type="button" className={it.id === value ? "active" : ""} onClick={() => onChange?.(it.id)}>
          <span className="jv-tabbar-icon">
            {it.icon}
            {it.badge ? <span className="jv-tab-badge">{it.badge}</span> : null}
          </span>
          <span>{it.label}</span>
        </button>
      ))}
    </nav>
  );
}
