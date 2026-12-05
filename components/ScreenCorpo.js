"use client";

import { useEffect, useState } from "react";
import PalestraLyfta from "./PalestraLyfta";
import CardSonno from "./CardSonno";
import { useTelefono } from "@/lib/useTelefono";
import CardWatch from "./CardWatch";
import CardNutrizione from "./CardNutrizione";
import CardSalute from "./CardSalute";
import CorpoRiassunto from "./CorpoRiassunto";
import CorpoTesta from "./CorpoTesta";
import CorpoAndamento from "./CorpoAndamento";
import { haFunzione } from "@/lib/app";
import TitoloGrande from "./TitoloGrande";

// Corpo (nov 2026, terza versione): le linguette stanno FISSE in alto, sempre visibili anche scorrendo — Oggi | Cibo | Sonno | Peso | Palestra —
// e un tocco cambia vista, senza pagine che si aprono sopra e senza tasto indietro (la versione a pagine chiedeva troppi tocchi). "Oggi" ha la
// frase, i riquadri (ognuno porta alla sua vista) e gli andamenti. Una vista si monta solo quando è aperta: le sue schede leggono i dati solo allora.
const CHIAVE = "jarvis:corpo-tab";   // l'ultima vista; la Home lo scrive per aprirne una precisa (lib/vaiAlCibo.js)
const VISTE = [
  { id: "oggi", nome: "Oggi" },
  { id: "cibo", nome: "Cibo" },
  { id: "sonno", nome: "Sonno", funzione: "corpoAvanzato" },
  { id: "peso", nome: "Peso" },
  { id: "allenamento", nome: "Palestra", funzione: "palestra" },
];

export default function ScreenCorpo({ active }) {
  // con la nuova struttura (struttura2) il Cibo ha una scheda sua nella barra in basso: qui non si ripete
  const viste = VISTE.filter((v) => (!v.funzione || haFunzione(v.funzione)) && !(v.id === "cibo" && haFunzione("struttura2")));
  const [vista, setVista] = useState("oggi");
  const tel = useTelefono();
  const [andamentiAperti, setAndamentiAperti] = useState(false);

  function apri(id) {
    if (!viste.some((v) => v.id === id)) return;
    setVista(id);
    try { localStorage.setItem(CHIAVE, id); } catch {}
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    try { const s = localStorage.getItem(CHIAVE); if (s && viste.some((v) => v.id === s)) setVista(s); } catch {}
    // la Home può chiedere una vista precisa (es. "cibo" dal riquadro del pasto)
    const on = (e) => apri(e.detail);
    window.addEventListener("jarvis:corpo-tab", on);
    return () => window.removeEventListener("jarvis:corpo-tab", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section id="screen-corpo" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Corpo</TitoloGrande>
      <div className="corpo-linguette" role="tablist" aria-label="Viste di Corpo">
        {viste.map((v) => (
          <button key={v.id} type="button" role="tab" id={`corpo-vista-${v.id}`} aria-selected={vista === v.id} aria-controls="corpo-pannello" className={vista === v.id ? "on" : ""} onClick={() => apri(v.id)}>{v.nome}</button>
        ))}
      </div>
      <div id="corpo-pannello" role="tabpanel" aria-labelledby={`corpo-vista-${vista}`}>
        {vista === "oggi" && (
          <>
            <CorpoTesta active={active} vai={apri} />
            <div className="corpo-sez">
              {tel ? (
                <button type="button" className="corpo-andamenti-tasto" aria-expanded={andamentiAperti} onClick={() => setAndamentiAperti((x) => !x)}>Andamenti <span aria-hidden="true">{andamentiAperti ? "▴" : "▾"}</span></button>
              ) : <h2 className="corpo-sez-h">Andamenti</h2>}
              {(!tel || andamentiAperti) && <CorpoAndamento active={active} />}
            </div>
            {/* riassunto da copiare per il medico o il nutrizionista (dic 2026, components/CorpoRiassunto.js) */}
            <CorpoRiassunto />
          </>
        )}
        {vista === "cibo" && <div className="grid corpo-grid"><CardNutrizione active={active} /></div>}
        {vista === "sonno" && <div className="grid corpo-grid"><CardSonno active={active} /><CardWatch active={active} /></div>}
        {vista === "peso" && <div className="grid corpo-grid"><CardSalute active={active} sezione="peso" /></div>}
        {vista === "allenamento" && <div className="grid corpo-grid"><PalestraLyfta active={active} /></div>}
      </div>
    </section>
  );
}
