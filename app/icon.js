import { ImageResponse } from "next/og";
import { APP } from "@/lib/app";
import { iconaProfilo332 } from "@/lib/icone/profilo3";
import { iconaProfilo232 } from "@/lib/icone/profilo2";

// Icona della scheda del browser (32px): lo stesso nucleo di luce ambra
// dell'icona per la schermata Home (app/apple-icon.js), senza pulviscolo
// — a questa misura sarebbe solo rumore.
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  if (APP.id === "profilo3") return iconaProfilo332();
  if (APP.id === "profilo2") return iconaProfilo232();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0e0d0c",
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
            background: "radial-gradient(circle, rgba(242,169,59,0.55) 0%, rgba(242,169,59,0.12) 50%, rgba(242,169,59,0) 72%)",
            display: "flex",
          }}
        />
        <div
          style={{
            display: "flex",
            width: 22,
            height: 22,
            borderRadius: 11,
            background: "radial-gradient(circle, #fffaf0 0%, #ffe9bd 16%, #f7b24a 36%, rgba(242,169,59,0.3) 52%, rgba(242,169,59,0) 70%)",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
