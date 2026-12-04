// Manifesto PWA — soprattutto per iOS: "Aggiungi alla schermata Home" da
// Safari usa queste informazioni per nome, icona e modalità a schermo
// intero. Sul Mac non cambia nulla per la finestra in sé, ma "Aggiungi
// al Dock" (Sonoma+) legge "shortcuts" sotto per il menu che compare
// tenendo premuta l'icona — niente da aprire, un tocco diretto sulla
// destinazione giusta invece di aprire l'app e poi cercarla. iOS/iPadOS
// ignora "shortcuts" del tutto: lì resta solo un'icona normale, nessun
// errore, semplicemente non compare nulla in più.
import { APP } from "@/lib/app";

export default function manifest() {
  return {
    name: APP.nome,
    short_name: APP.nome,
    description: "La tua dashboard personale",
    id: "/",
    lang: "it",
    dir: "ltr",
    categories: ["productivity", "lifestyle"],
    start_url: "/",
    display: "standalone",
    background_color: APP.id === "profilo2" ? "#170f16" : APP.id === "profilo3" ? "#080d16" : "#0e0d0c",
    theme_color: APP.id === "profilo2" ? "#170f16" : APP.id === "profilo3" ? "#080d16" : "#0e0d0c",
    icons: [
      { src: "/icon", sizes: "32x32", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
      // Chrome/Android vuole le icone anche in 192 e 512 (solo Profilo3 le aveva).
      ...(APP.id === "profilo3" ? [{ src: "/icon-192", sizes: "192x192", type: "image/png", purpose: "any maskable" }, { src: "/icon-512", sizes: "512x512", type: "image/png", purpose: "any maskable" }] : []),
    ],
    shortcuts: [
      { name: "Nuova cattura", url: "/?capture=1", description: "Scrivi subito un pensiero, un task, una spesa" },
      { name: "Finanze", url: "/?screen=finanze", description: "Apri Finanze" },
      { name: "Task", url: "/?screen=crm", description: "Apri Task" },
      { name: "Chiudi la giornata", url: "/?screen=review", description: "Il rituale di fine giornata" },
    ],
  };
}
