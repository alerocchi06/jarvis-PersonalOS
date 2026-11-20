"use client";

import { useRef, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { fileToCompressedImage } from "@/lib/clientImage";
import { leggiFile } from "@/lib/appuntiPdf";
import { azioniPer, ETICHETTE_TIPO } from "@/lib/documenti";
import { IconNote } from "./icons";

// La posta dei documenti (nov 2026): scegli la foto o il PDF di un documento (bolletta, scontrino, biglietto, referto,
// contratto…), un modello lo legge e Jarvis PROPONE cosa farne. Ogni azione parte solo se premi il suo pulsante: niente
// viene registrato da solo. Il modello si chiama solo quando carichi un file (mai al caricamento della pagina).
const eur = (v) => `€ ${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 2 })}`;
const dataBreve = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

async function esegui(a) {
  const post = async (url, corpo) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "non riuscito");
  };
  if (a.kind === "spesa") return post("/api/expenses", a.payload);
  if (a.kind === "task") return post("/api/tasks", a.payload);
  if (a.kind === "nota") return post("/api/memoria", a.payload);
  if (a.kind === "appuntamento") return post("/api/appointments", { title: a.payload.title, start: new Date(`${a.payload.data}T${a.payload.ora}:00`).toISOString() });
}

export default function CardDocumenti() {
  const inputRef = useRef(null);
  const [stato, setStato] = useState({ fase: "", messaggio: "" });   // "" | "legge" | "pronto" | "errore"
  const [doc, setDoc] = useState(null);
  const [fatte, setFatte] = useState({});   // id azione → "ok" | "errore" | "in corso"

  async function scegli(ev) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setDoc(null); setFatte({});
    setStato({ fase: "legge", messaggio: `Leggo «${file.name}»…` });
    try {
      let corpo;
      if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        const pagine = await leggiFile(file);
        corpo = { testo: pagine.map((p) => p.testo).join("\n") };
      } else {
        const img = await fileToCompressedImage(file);
        corpo = { image: img.base64, mediaType: img.mediaType };
      }
      const res = await fetch("/api/documenti/analizza", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "lettura non riuscita");
      setDoc(d.doc);
      setStato({ fase: "pronto", messaggio: "" });
    } catch (e) {
      setStato({ fase: "errore", messaggio: e.message || "Non sono riuscito a leggere il file." });
    }
  }

  async function fai(a) {
    setFatte((f) => ({ ...f, [a.id]: "in corso" }));
    try { await esegui(a); setFatte((f) => ({ ...f, [a.id]: "ok" })); notifyCapture(); }
    catch { setFatte((f) => ({ ...f, [a.id]: "errore" })); }
  }

  const azioni = azioniPer(doc);

  return (
    <div className="card c12 documenti" id="card-documenti">
      <div className="card-head">
        <h3 className="card-title"><IconNote /> Posta dei documenti</h3>
        <button type="button" className="refresh-btn" onClick={() => inputRef.current?.click()} disabled={stato.fase === "legge"}>{stato.fase === "legge" ? "Leggo…" : "Carica un documento"}</button>
        <input ref={inputRef} type="file" accept="image/*,application/pdf,.pdf" style={{ display: "none" }} onChange={scegli} />
      </div>

      {stato.fase === "" && <span className="dim doc-nota">Una foto o un PDF di una bolletta, uno scontrino, un biglietto, un referto o un contratto: lo leggo e ti propongo cosa farne (spesa, task con la scadenza, appuntamento, nota). Non registro niente finché non confermi.</span>}
      {stato.fase === "legge" && <span className="dim doc-nota">{stato.messaggio}</span>}
      {stato.fase === "errore" && <span className="doc-errore">{stato.messaggio}</span>}

      {doc && (
        <div className="doc-risultato">
          <div className="doc-testa">
            <span className="doc-tipo">{ETICHETTE_TIPO[doc.tipo]}</span>
            <b>{doc.titolo}</b>
            <div className="doc-dati">
              {doc.emittente && <span>{doc.emittente}</span>}
              {doc.importo != null && <span>{eur(doc.importo)}</span>}
              {doc.data && <span>del {dataBreve(doc.data)}</span>}
              {doc.scadenza && <span>scade il {dataBreve(doc.scadenza)}</span>}
            </div>
            {doc.riassunto && <p>{doc.riassunto}</p>}
          </div>
          <ul className="doc-azioni">
            {azioni.map((a) => (
              <li key={a.id}>
                <span>{a.etichetta}</span>
                {fatte[a.id] === "ok" ? <em className="ok">Fatto ✓</em> : (
                  <button type="button" onClick={() => fai(a)} disabled={fatte[a.id] === "in corso"}>{fatte[a.id] === "in corso" ? "…" : fatte[a.id] === "errore" ? "Riprova" : "Fallo"}</button>
                )}
              </li>
            ))}
          </ul>
          <span className="dim doc-nota">Controlla i dati prima di confermare: la lettura di una foto può sbagliare.</span>
        </div>
      )}
    </div>
  );
}
