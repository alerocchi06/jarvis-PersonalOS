import { ImageResponse } from "next/og";

// Icona 512×512 per l'installazione PWA su Android/Chrome (e come sorgente
// per l'icona adattiva del launcher — il fondo pieno arriva fino al bordo,
// sicura anche se il sistema la ritaglia a cerchio/squircle). Stessa scena
// di app/icon.js e app/apple-icon.js, solo più grande.
export async function GET() {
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
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 440,
            height: 440,
            borderRadius: 220,
            background: "radial-gradient(circle, rgba(63,169,245,0.55) 0%, rgba(63,169,245,0.12) 50%, rgba(63,169,245,0) 72%)",
            display: "flex",
          }}
        />
        <div
          style={{
            display: "flex",
            width: 300,
            height: 300,
            borderRadius: 150,
            background: "radial-gradient(circle, #eaf6ff 0%, #bfe0ff 16%, #3fa9f5 36%, rgba(63,169,245,0.3) 52%, rgba(63,169,245,0) 70%)",
          }}
        />
      </div>
    ),
    { width: 512, height: 512 }
  );
}
