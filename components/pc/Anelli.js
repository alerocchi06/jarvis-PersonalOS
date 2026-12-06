"use client";

// Gli anelli del giorno sul computer (6 dic 2026, Corpo rifatto): tre anelli uno dentro l'altro come nell'app Fitness di Apple.
// anelli: [{ nome, valore, obiettivo, colore, testo }]. Il numero sta scritto accanto: il colore non è mai l'unica informazione.
export default function Anelli({ anelli }) {
  return (
    <div className="pc-anelli">
      <svg viewBox="0 0 160 160" role="img" aria-label={anelli.map((a) => `${a.nome} ${a.testo}`).join(", ")}>
        {anelli.map((a, i) => {
          const r = 70 - i * 18;
          const giro = 2 * Math.PI * r;
          const parte = a.obiettivo > 0 ? Math.min(1, a.valore / a.obiettivo) : 0;
          return (
            <g key={a.nome} transform="rotate(-90 80 80)">
              <circle cx="80" cy="80" r={r} fill="none" stroke={a.colore} strokeOpacity="0.18" strokeWidth="14" />
              {parte > 0 && <circle cx="80" cy="80" r={r} fill="none" stroke={a.colore} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(parte * giro).toFixed(1)} ${giro.toFixed(1)}`} />}
            </g>
          );
        })}
      </svg>
      <ul>
        {anelli.map((a) => (
          <li key={a.nome}><span>{a.nome}</span><b style={{ color: a.colore }} className="privacy-sensitive">{a.testo}</b></li>
        ))}
      </ul>
    </div>
  );
}
