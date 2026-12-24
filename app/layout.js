import { headers } from "next/headers";
import { Instrument_Sans, Bricolage_Grotesque } from "next/font/google";
import { APP } from "@/lib/app";
import "./globals.css";
// Aspetto "Nuovo": l'unico aspetto dell'app, uno strato sopra globals.css
// attivo con <html data-look="nuovo"> (scritto nel markup del server, sotto).
// Il "Classico" non esiste più: non c'è più un interruttore in Impostazioni.
import "./look-nuovo.css";
// Aspetto "Calma" (6 nov 2026): chiaro, arioso, un solo accento vermiglio; scritto sopra look-nuovo.css (vedi il commento in testa).
import "./look-calma.css";
import "./look-home.css";
import "./look-home-fase.css";
import "./look-cibo.css";
import "./look-home-moto.css";
import "./look-telefono.css";
import "./look-notifiche.css";
import "./look-news.css";
import "./look-palestra.css";
import "./look-jarvis.css";
import "./look-f1.css";
import "./look-corpo.css";
import "./look-soldi.css";
import "./look-task.css";
import "./look-uni.css";
import "./look-incarichi.css";
import "./look-agenti.css";
import "./look-review.css";
import "./look-settings.css";
import "./look-viaggi.css";
import "./look-corpo-tab.css";
import "./look-trascina.css";
import "./look-profilo2.css";
import "./look-profilo2-home.css";
import "./look-entrate.css";
import "./look-profilo3.css";
import "./look-profilo3-home.css";
import "./look-struttura.css";    // la struttura comune del restyling: token, componenti base, barre (26 nov 2026)
import "./look-home-ritocco.css"; // restyling a reparti: la Home (usa i token qui sopra)
import "./look-corpo-soldi-ritocco.css"; // restyling a reparti: Corpo e Soldi
import "./look-task-ritocco.css"; // restyling a reparti: Task
import "./look-uni-ritocco.css";  // restyling a reparti: Università
import "./look-incarichi-ritocco.css"; // restyling a reparti: Incarichi
import "./look-review-ritocco.css";    // restyling a reparti: Review
import "./look-settings-ritocco.css";  // restyling a reparti: Impostazioni
import "./look-minori-ritocco.css";    // restyling a reparti: News, Notifiche, Agenti, Altro
import "./look-rifiniture.css";   // le rifiniture
import "./look-apple.css";   // per ultimo: Jarvis come un'app nativa Apple (solo Jarvis, Profilo2 e Profilo3 no)
// Misure vere dalle aperture sul telefono (Web Vitals: LCP, INP, CLS), nel pannello Vercel → Speed Insights. Fase 3.
import { SpeedInsights } from "@vercel/speed-insights/next";

// Due caratteri scelti insieme: Instrument Sans (testo e numeri, caldo e nitido) e Bricolage
// Grotesque (solo i titoli grandi, con un po' di carattere). Si scaricano a build e si servono
// dal nostro sito (next/font), non da Google a ogni apertura.
const fontSans = Instrument_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const fontDisplay = Bricolage_Grotesque({
  variable: "--font-display-next",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

export const metadata = {
  title: `${APP.nome}`,
  description: "La tua dashboard personale",
  // "Aggiungi alla schermata Home" su iPhone: capable+title fanno sì che si
  // apra a schermo intero, senza barra di Safari, come un'app vera. Sul Mac
  // questi tag non hanno alcun effetto — resta un sito normale.
  appleWebApp: {
    capable: true,
    title: `${APP.nome}`,
    statusBarStyle: "black-translucent",
  },
};

export const viewport = {
  // Il colore della barra di stato (Android, Safari): Jarvis segue il tema chiaro/scuro del telefono, quindi due colori, uno
  // per modo (prima era sempre scuro, anche con l'app chiara). Profilo2 e Profilo3 restano scure come il loro aspetto.
  themeColor: APP.id === "profilo2" ? "#170f16" : APP.id === "profilo3" ? "#080d16" : [
    { media: "(prefers-color-scheme: light)", color: "#f5f4f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0d0c" },
  ],
  width: "device-width",
  // L'app si disegna fino ai bordi dello schermo (isola dinamica in alto, barra Home in basso): i margini di sicurezza
  // (env(safe-area-inset-*)) restano a carico dei CSS, vedi app/look-telefono.css. Senza, sull'iPhone la barra di stato
  // e la barra in alto si pestavano o lasciavano una fascia vuota.
  viewportFit: "cover",
  initialScale: 1,
  // Lo zoom con due dita è di nuovo permesso (27 nov 2026, accessibilità: chi vuole leggere più grande deve poterlo
  // fare). Lo zoom per errore col doppio tocco resta spento da touch-action: manipulation (app/look-telefono.css) e
  // da touch-action: pan-y sulla pagina (app/css/01-base.css).
  // Su Chrome/Android questo fa restringere davvero il viewport quando la
  // tastiera compare, così "bottom: 0" vuol dire "appena sopra i tasti".
  // Safari su iPhone lo IGNORA (per un po' si è creduto che bastasse —
  // segnalato ancora "tutto storto quando scrivi"): lì la tastiera si
  // misura a mano, vedi lib/useKeyboardInset.js. Resta per Android.
  interactiveWidget: "resizes-content",
};

// Applicato prima che React idrati la pagina — altrimenti un istante di
// tema scuro (il predefinito del CSS) lampeggia prima di passare al
// chiaro salvato, visibile a ogni apertura per chi ha scelto il chiaro.
const THEME_INIT_SCRIPT = `
  try {
    var t = localStorage.getItem("jarvis:theme") || "auto";   // senza una scelta si segue il telefono
    // "auto": segue il telefono (chiaro di giorno, scuro di notte se il
    // sistema è impostato così), anche mentre l'app è aperta.
    var light = t === "light" || (t === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches);
    if (light) document.documentElement.dataset.theme = "light";
    if (t === "auto") {
      window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", function (e) {
        if ((localStorage.getItem("jarvis:theme") || "auto") !== "auto") return;
        if (e.matches) document.documentElement.dataset.theme = "light"; else delete document.documentElement.dataset.theme;
      });
    }
    var pzRaw = localStorage.getItem("jarvis:personalizza");
    if (pzRaw) {
      var pz = JSON.parse(pzRaw);
      if (pz && typeof pz === "object") {
        if (pz.accento && pz.accento !== "vermiglio") document.documentElement.dataset.accento = pz.accento;
        if (pz.testo && pz.testo !== "normale") document.documentElement.dataset.testo = pz.testo;
        if (pz.compatto) document.documentElement.dataset.compatto = "1";
      }
    }
  } catch (e) {}
`;

// Registrato dopo "load", non prima: l'installazione del Service Worker fa
// il suo primo giro di richieste di rete anche lei, e non deve competere
// con quelle davvero urgenti (dati, chunk della pagina) per la stessa
// banda proprio nei secondi più critici dell'apertura — vedi public/sw.js
// per il perché esiste (aperture da icona su iPhone molto più lente di
// una scheda Safari già aperta, stessa rete, verificato con uno screen
// recording).
const SW_REGISTER_SCRIPT = `
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    });
  }
`;

// suppressHydrationWarning su <html>: data-theme lo aggiunge lo script
// sopra, prima che React idrati — senza, React lo tratta come un errore
// suo e lo segnala in console a ogni apertura per chi ha scelto il
// chiaro, anche se non c'è niente di rotto (vedi THEME_INIT_SCRIPT).
export default async function RootLayout({ children }) {
  // Il nonce che proxy.js genera a ogni richiesta (diverso ogni volta) —
  // la Content-Security-Policy in proxy.js accetta solo script marcati con
  // questo stesso valore, per la richiesta in corso. Senza, il browser
  // blocca i due <script> qui sotto (vedi la Console per l'errore esatto
  // se un giorno smettessero di funzionare) — ma non più lo stile: quello
  // ora sta già nell'HTML, vedi il commento su THEME_INIT_SCRIPT sopra.
  const nonce = (await headers()).get("x-nonce") || undefined;
  return (
    <html lang="it" data-look="nuovo" data-app={APP.id} className={`${fontSans.variable} ${fontDisplay.variable}`} suppressHydrationWarning>
      <head>
        {/* Il browser apre la connessione al database mentre ancora
            scarica la pagina, invece di aspettare la prima lettura: su
            rete mobile sono qualche centinaio di millisecondi risparmiati
            a ogni apertura (DNS + TLS fatti in anticipo). Stesso motivo
            per il meteo, che il saluto chiede subito dopo. */}
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />
        <link rel="dns-prefetch" href="https://api.open-meteo.com" />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: SW_REGISTER_SCRIPT }} />
      </head>
      <body>{children}<SpeedInsights /></body>
    </html>
  );
}
