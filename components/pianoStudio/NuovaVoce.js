"use client";

// Una voce nuova scritta su un giorno del calendario (area A1): materia, cosa studiare, mattina o pomeriggio. Va nelle modifiche non
// salvate come le altre (operazione "aggiungi" in lib/pianoStudioModifica.js); si salva col pulsante Salva.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function NuovaVoce({ giorno, materie, aggiungi, onChiudi }) {
  const [materia, setMateria] = useState(materie[0] || "");
  const [testo, setTesto] = useState("");
  const [fascia, setFascia] = useState("");
  const [quando, setQuando] = useState(giorno);
  const [errore, setErrore] = useState("");
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);
  function conferma(e) {
    e.preventDefault();
    const err = aggiungi({ tipo: "aggiungi", a: quando, materia, testo, fascia: fascia || null });
    if (err) setErrore(err); else onChiudi();
  }
  return createPortal(
    <div className="ps-scheda-fondo" onClick={onChiudi}>
      <form className="ps-scheda" role="dialog" aria-modal="true" aria-label="Nuova voce del piano" onClick={(e) => e.stopPropagation()} onSubmit={conferma}>
        <div className="ps-scheda-testa"><b>Nuova voce</b><button type="button" className="ps-x" aria-label="Chiudi" onClick={onChiudi}>×</button></div>
        {errore && <p className="dz-bozza-errore" role="alert">{errore}</p>}
        <section className="ps-scheda-parte">
          <div className="ps-scheda-riga">
            <select value={materia} onChange={(e) => setMateria(e.target.value)} aria-label="Materia">{materie.map((m) => <option key={m} value={m}>{m}</option>)}</select>
            <input type="date" value={quando} onChange={(e) => setQuando(e.target.value)} aria-label="Giorno" />
          </div>
          <div className="ps-scheda-riga" style={{ marginTop: 8 }}>
            <input type="text" value={testo} maxLength={120} autoFocus placeholder="es. File 9 (1–30)" onChange={(e) => setTesto(e.target.value)} aria-label="Cosa studiare" />
            <select value={fascia} onChange={(e) => setFascia(e.target.value)} aria-label="Momento della giornata">
              <option value="">quando vuoi</option><option value="mattina">mattina</option><option value="pomeriggio">pomeriggio</option>
            </select>
          </div>
        </section>
        <div className="dz-bozza-azioni"><button type="button" onClick={onChiudi}>Annulla</button><button type="submit" className="primario" disabled={!testo.trim()}>Aggiungi</button></div>
      </form>
    </div>,
    document.body,
  );
}
