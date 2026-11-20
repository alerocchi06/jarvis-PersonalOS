// Le icone di Profilo3 (azzurro su blu notte), usate da app/icon.js e app/apple-icon.js quando l'app è Profilo3.
import { ImageResponse } from "next/og";

const size = { width: 180, height: 180 };
const sizeIcona = { width: 32, height: 32 };

// Icona per "Aggiungi alla schermata Home" su iPhone. iOS applica da solo
// gli angoli arrotondati: qui il fondo dev'essere pieno, senza trasparenza.
// "Orizzonte", in azzurro (il colore di Profilo3, distinto dall'ambra di
// Jarvis e dal rosa di Profilo2): la scritta PROFILO3 spaziata con un filo di
// luce sotto, e una luce azzurra che sale dal basso come un'alba — la
// stessa scena della schermata d'apertura (look-nuovo.css, .app-splash).

export function iconaProfilo3Apple() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#080d16",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* L'alba: un gradiente radiale in SVG (non un div col gradiente
            CSS: il generatore di icone di Next tagliava a metà un div che
            esce dai bordi — segnalato: "è storta"). Il centro della luce
            sta sotto il bordo inferiore, solo la parte alta sale nell'icona. */}
        <svg width="180" height="180" viewBox="0 0 180 180" style={{ position: "absolute", left: 0, top: 0 }}>
          <defs>
            <radialGradient id="dawn" cx="90" cy="224" r="190" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#eaf6ff" />
              <stop offset="0.14" stopColor="#8ecdfb" />
              <stop offset="0.25" stopColor="#3fa9f5" />
              <stop offset="0.38" stopColor="#1f6fc9" stopOpacity="0.7" />
              <stop offset="0.54" stopColor="#0d3a66" stopOpacity="0.32" />
              <stop offset="0.7" stopColor="#0a1a2e" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="180" height="180" fill="url(#dawn)" />
        </svg>
        <div
          style={{
            display: "flex",
            marginTop: -14,
            marginLeft: 7,
            fontSize: 26,
            fontWeight: 700,
            fontFamily: "sans-serif",
            letterSpacing: 7,
            color: "#eaf3fb",
          }}
        >
          PROFILO3
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 13,
            width: 44,
            height: 2,
            borderRadius: 2,
            background: "linear-gradient(90deg, rgba(150,209,255,0), #8ecdfb, rgba(150,209,255,0))",
          }}
        />
      </div>
    ),
    { ...size }
  );
}


// Icona della scheda del browser (32px): lo stesso nucleo di luce azzurra
// dell'icona per la schermata Home (app/apple-icon.js), senza pulviscolo
// — a questa misura sarebbe solo rumore.

export function iconaProfilo332() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#080d16",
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
            background: "radial-gradient(circle, rgba(63,169,245,0.55) 0%, rgba(63,169,245,0.12) 50%, rgba(63,169,245,0) 72%)",
            display: "flex",
          }}
        />
        <div
          style={{
            display: "flex",
            width: 22,
            height: 22,
            borderRadius: 11,
            background: "radial-gradient(circle, #eaf6ff 0%, #bfe0ff 16%, #3fa9f5 36%, rgba(63,169,245,0.3) 52%, rgba(63,169,245,0) 70%)",
          }}
        />
      </div>
    ),
    { ...sizeIcona }
  );
}
