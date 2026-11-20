// Le icone di Profilo2 (ciano su prugna: l'anello è la sua identità), usate da app/icon.js e app/apple-icon.js quando l'app è Profilo2.
import { ImageResponse } from "next/og";

const size = { width: 180, height: 180 };
const sizeIcona = { width: 32, height: 32 };

// Icona per "Aggiungi alla schermata Home" su iPhone. iOS applica da solo
// gli angoli arrotondati: qui il fondo dev'essere pieno, senza trasparenza.
// Ridisegno (settembre 2026, portato da Jarvis): la stessa identità
// dell'aspetto Nuovo — fondo prugna caldo, un nucleo di luce ciano e il
// suo pulviscolo intorno, come l'anello della Home (.profilo2-orb-halo —
// ciano, non l'accento rosa: l'anello è l'identità propria di Profilo2).
// Niente scritta: sotto l'icona iOS mostra già "Profilo2". L'icona
// precedente è nella storia git.

const C = 90;
// Pulviscolo deterministico (angolo aureo): sempre lo stesso disegno a
// ogni generazione, niente Math.random.
const DOTS = Array.from({ length: 54 }, (_, i) => {
  const a = i * 2.39996;
  const r = 30 + ((i * 37) % 44);
  return {
    cx: C + r * Math.cos(a),
    cy: C + r * Math.sin(a),
    r: 0.9 + ((i * 7) % 5) * 0.35,
    o: 0.25 + ((i * 11) % 7) * 0.09,
  };
});

export function iconaProfilo2Apple() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(circle at 50% 46%, #211a24 0%, #17121a 48%, #170f16 78%)",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 164,
            height: 164,
            borderRadius: 82,
            background: "radial-gradient(circle, rgba(56,189,248,0.5) 0%, rgba(56,189,248,0.14) 42%, rgba(56,189,248,0) 70%)",
            display: "flex",
          }}
        />
        <svg width="180" height="180" viewBox="0 0 180 180" style={{ position: "absolute" }}>
          {DOTS.map((d, i) => (
            <circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill="#bae6fd" fillOpacity={d.o} />
          ))}
        </svg>
        <div
          style={{
            display: "flex",
            width: 96,
            height: 96,
            borderRadius: 48,
            background: "radial-gradient(circle, #f0fbff 0%, #cceefd 12%, #57bff5 30%, rgba(56,189,248,0.35) 48%, rgba(56,189,248,0) 68%)",
          }}
        />
      </div>
    ),
    { ...size }
  );
}


// Icona della scheda del browser (32px): lo stesso nucleo di luce ciano
// dell'icona per la schermata Home (app/apple-icon.js — .profilo2-orb-halo,
// non l'accento rosa: l'anello è l'identità propria di Profilo2), senza
// pulviscolo — a questa misura sarebbe solo rumore.

export function iconaProfilo232() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#170f16",
          borderRadius: 7,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 30,
            height: 30,
            borderRadius: 15,
            background: "radial-gradient(circle, rgba(56,189,248,0.55) 0%, rgba(56,189,248,0.12) 50%, rgba(56,189,248,0) 72%)",
            display: "flex",
          }}
        />
        <div
          style={{
            display: "flex",
            width: 22,
            height: 22,
            borderRadius: 11,
            background: "radial-gradient(circle, #f0fbff 0%, #cceefd 16%, #57bff5 36%, rgba(56,189,248,0.3) 52%, rgba(56,189,248,0) 70%)",
          }}
        />
      </div>
    ),
    { ...sizeIcona }
  );
}
