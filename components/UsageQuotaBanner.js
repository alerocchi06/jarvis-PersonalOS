"use client";

import { useEffect, useState } from "react";
import { VOICE_QUOTA_EVENT } from "@/lib/speech";

// Avviso esplicito chiesto dall'utente: quando la quota gratuita mensile
// di ElevenLabs finisce, Jarvis continua a rispondere a voce (con la voce
// di sistema, vedi speakSmart in lib/speech.js) — ma lo dice, non lo fa
// in silenzio. Resta visibile finché non viene chiuso a mano: a differenza
// di un errore di rete non "passa da solo" prima del mese successivo.
export default function UsageQuotaBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setVisible(true);
    window.addEventListener(VOICE_QUOTA_EVENT, onQuotaExceeded);
    return () => window.removeEventListener(VOICE_QUOTA_EVENT, onQuotaExceeded);
  }, []);

  if (!visible) return null;
  return (
    <div className="offline-banner" role="status">
      Quota vocale gratuita di questo mese finita — rispondo con la voce di sistema. Torna disponibile il mese prossimo.
      <button type="button" onClick={() => setVisible(false)} aria-label="Chiudi avviso" className="offline-banner-close">
        ✕
      </button>
    </div>
  );
}
