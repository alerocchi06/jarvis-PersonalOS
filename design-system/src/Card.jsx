import React from "react";

/** Scheda: il contenitore di ogni blocco dell'app. `title` va in maiuscoletto con l'icona a sinistra; `action` è un piccolo controllo a destra (una pillola, un «+»). */
export function Card({ title, icon, sub, action, span = 12, className = "", children, ...rest }) {
  return (
    <section className={`jv-card jv-c${span} ${className}`.trim()} {...rest}>
      {(title || action) && (
        <div className="jv-card-head">
          <span className="jv-card-title">
            {icon && <span className="jv-icon" aria-hidden="true">{icon}</span>}
            {title}
          </span>
          {sub && <span className="jv-card-sub">{sub}</span>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
