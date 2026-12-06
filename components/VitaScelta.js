"use client";

// Vita (6 dic 2026, la barra scelta dall'utente: Oggi · Task · Uni · Soldi · Vita): Cibo e Corpo sono le due metà di Vita.
// In cima a entrambe c'è questa scelta, Alimentazione | Salute, che passa dall'una all'altra (evento jarvis:vai, app/page.js)
// e ricorda l'ultima usata (la scheda Vita della barra riapre quella, TopBar.js).
export default function VitaScelta({ attiva }) {
  const vai = (id) => {
    try { localStorage.setItem("jarvis:vita", id); } catch {}
    if (id !== attiva) window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: id }));
  };
  return (
    <div className="vita-scelta" role="tablist" aria-label="Vita">
      {[["cibo", "Alimentazione"], ["corpo", "Salute"]].map(([id, nome]) => (
        <button key={id} type="button" role="tab" aria-selected={attiva === id} className={attiva === id ? "on" : ""} onClick={() => vai(id)}>{nome}</button>
      ))}
    </div>
  );
}
