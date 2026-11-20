import { ImageResponse } from "next/og";

// Icona 192×192 per l'installazione PWA su Android/Chrome — manifest.js
// la elenca esplicitamente (Chrome, a differenza di Safari, la vuole in
// più taglie per "Aggiungi alla schermata Home"). Stessa scena di
// app/icon.js e app/apple-icon.js, solo più grande.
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
            width: 176,
            height: 176,
            borderRadius: 88,
            background: "radial-gradient(circle, rgba(63,169,245,0.55) 0%, rgba(63,169,245,0.12) 50%, rgba(63,169,245,0) 72%)",
            display: "flex",
          }}
        />
        <div
          style={{
            display: "flex",
            width: 128,
            height: 128,
            borderRadius: 64,
            background: "radial-gradient(circle, #eaf6ff 0%, #bfe0ff 16%, #3fa9f5 36%, rgba(63,169,245,0.3) 52%, rgba(63,169,245,0) 70%)",
          }}
        />
      </div>
    ),
    { width: 192, height: 192 }
  );
}
