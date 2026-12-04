"use client";

// L'avviso in basso quando un salvataggio non riesce (lib/avviso.js). Uno per volta, resta 6 secondi o finché non tocchi "ok".
import { useEffect, useState } from "react";
import { EVENTO_NON_SALVATO } from "@/lib/avviso";

export default function AvvisoNonSalvato() {
  const [cosa, setCosa] = useState(null);
  useEffect(() => {
    let timer = null;
    const su = (e) => {
      setCosa(e.detail?.cosa || "");
      clearTimeout(timer);
      timer = setTimeout(() => setCosa(null), 6000);
    };
    window.addEventListener(EVENTO_NON_SALVATO, su);
    return () => { window.removeEventListener(EVENTO_NON_SALVATO, su); clearTimeout(timer); };
  }, []);
  if (cosa === null) return null;
  return (
    <div className="avviso-non-salvato" role="alert">
      <span>Non salvato{cosa ? `: ${cosa}` : ""}. Controlla la connessione e riprova.</span>
      <button type="button" onClick={() => setCosa(null)}>ok</button>
    </div>
  );
}
