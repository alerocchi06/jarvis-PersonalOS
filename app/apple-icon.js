import { ImageResponse } from "next/og";
import { APP } from "@/lib/app";
import { iconaProfilo3Apple } from "@/lib/icone/profilo3";
import { iconaProfilo2Apple } from "@/lib/icone/profilo2";

// Icona per "Aggiungi alla schermata Home" su iPhone. iOS applica da solo
// gli angoli arrotondati: qui il fondo dev'essere pieno, senza trasparenza.
// "Orizzonte" (settembre 2026, scelta tra tre proposte): la scritta JARVIS
// spaziata con un filo di luce sotto, e una luce ambra che sale dal basso
// come un'alba — la stessa scena della schermata d'apertura
// (look-nuovo.css, .app-splash). La versione precedente è nella storia git.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  if (APP.id === "profilo3") return iconaProfilo3Apple();
  if (APP.id === "profilo2") return iconaProfilo2Apple();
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
          background: "#0b0a09",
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
              <stop offset="0" stopColor="#fff0d2" />
              <stop offset="0.14" stopColor="#ffc56b" />
              <stop offset="0.25" stopColor="#f2a93b" />
              <stop offset="0.38" stopColor="#d6781e" stopOpacity="0.7" />
              <stop offset="0.54" stopColor="#6e3810" stopOpacity="0.32" />
              <stop offset="0.7" stopColor="#28180a" stopOpacity="0" />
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
            color: "#fbf4ea",
          }}
        >
          JARVIS
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 13,
            width: 44,
            height: 2,
            borderRadius: 2,
            background: "linear-gradient(90deg, rgba(255,214,150,0), #ffd08a, rgba(255,214,150,0))",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
