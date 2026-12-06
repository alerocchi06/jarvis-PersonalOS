"use client";

// Il computer come un'app Mac nativa (6 dic 2026): a sinistra un elenco (le voci della sezione), a destra il dettaglio, ognuno con la sua
// scorrevolezza, come Promemoria e Note. Sul telefono e sul tablet (attivo = false) mostra solo il contenuto, com'era: nessuna differenza.
export default function Pc3({ attivo, indice, children }) {
  if (!attivo) return <>{children}</>;
  return (
    <div className="pc3">
      <aside className="pc3-indice">{indice}</aside>
      <div className="pc3-dettaglio">{children}</div>
    </div>
  );
}
