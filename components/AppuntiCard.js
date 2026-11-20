"use client";

import { useEffect, useRef, useState } from "react";
import { spezza, cerca } from "@/lib/appunti";
import { leggiFile } from "@/lib/appuntiPdf";
import { elenca, salva, togli, tuttiIPezzi } from "@/lib/appuntiStore";
import { nuovaCarta } from "@/lib/fsrs";
import { getTodayKey } from "@/lib/date";
import { APP } from "@/lib/app";

// Chat con i tuoi appunti: carichi i PDF (con testo) o i .txt delle lezioni; restano nel browser di
// questo dispositivo. Quando chiedi qualcosa, Jarvis cerca i passaggi giusti e a Groq (gratis) arrivano solo
// quelli, con file e pagina: risponde da lì e cita la fonte, oppure dice che non lo trova. Puoi anche farti
// fare una domanda da un passaggio a caso e metterla nelle carte del ripasso.
export default function AppuntiCard({ university, persist, subjects }) {
  const materie = [...new Set([...subjects, ...(university.exams || []).map((e) => e.subject), ...((university.studyPlan?.materie || []).map((m) => m.nome))].filter(Boolean))];
  const [docs, setDocs] = useState([]);
  const [materia, setMateria] = useState("");           // "" = tutte
  const [carico, setCarico] = useState(null);           // { nome, i, n }
  const [errore, setErrore] = useState("");
  const [domanda, setDomanda] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [risposta, setRisposta] = useState(null);       // { testo, fonti }
  const [quiz, setQuiz] = useState(null);               // { domanda, risposta, fonte, mostra }
  const [msg, setMsg] = useState("");
  const fileRef = useRef(null);
  const mat = materia || "";

  const ricarica = () => elenca().then(setDocs).catch(() => setDocs([]));
  useEffect(() => { ricarica(); }, []);

  async function carica(e) {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    setErrore("");
    for (const file of files) {
      try {
        setCarico({ nome: file.name, i: 0, n: 1 });
        const pagine = await leggiFile(file, (i, n) => setCarico({ nome: file.name, i, n }));
        const chunks = spezza(pagine);
        await salva({ id: crypto.randomUUID(), materia: mat || materie[0] || "Generale", nome: file.name.slice(0, 80), pagine: pagine.length, chunks, aggiunto: Date.now() });
      } catch (err) { setErrore(`${file.name}: ${err.message || "non sono riuscito a leggerlo"}`); }
    }
    setCarico(null);
    ricarica();
  }

  async function chiedi(e) {
    e.preventDefault();
    const q = domanda.trim();
    if (!q || attesa) return;
    setAttesa(true); setErrore(""); setRisposta(null); setQuiz(null);
    try {
      const pezzi = cerca(await tuttiIPezzi(mat), q, 6);
      const r = await fetch("/api/appunti", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domanda: q, estratti: pezzi }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "errore");
      setRisposta({ testo: d.risposta, fonti: d.fonti || [] });
    } catch (err) { setErrore(err.message || "Qualcosa non va: riprova."); } finally { setAttesa(false); }
  }

  async function fammiUnaDomanda() {
    setAttesa(true); setErrore(""); setRisposta(null); setQuiz(null); setMsg("");
    try {
      const pezzi = (await tuttiIPezzi(mat)).filter((p) => p.testo.length > 300);
      if (!pezzi.length) throw new Error("Carica prima degli appunti con testo.");
      const estratto = pezzi[Math.floor(Math.random() * pezzi.length)];
      const r = await fetch("/api/appunti", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "domanda", estratto }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "errore");
      setQuiz({ ...d, mostra: false });
    } catch (err) { setErrore(err.message || "Non ci sono riuscito: riprova."); } finally { setAttesa(false); }
  }

  function aggiungiAlRipasso() {
    const t = getTodayKey();
    const carte = university.ripasso || [];
    const c = { ...nuovaCarta({ id: crypto.randomUUID(), materia: mat || materie[0] || "Generale", testo: quiz.domanda.slice(0, 110), oggi: t }), qa: { d: quiz.domanda, r: `${quiz.risposta} [${quiz.fonte}]` } };
    persist({ ...university, ripasso: [...carte, c].slice(0, 300) });
    setMsg("Aggiunta alle carte del ripasso.");
  }

  const pagineTot = docs.reduce((n, d) => n + d.pagine, 0);
  return (
    <div className="card c12 appunti">
      <div className="card-head"><h3 className="card-title">Chiedi ai tuoi appunti</h3></div>
      <p className="dim" style={{ fontSize: "12.5px" }}>Carica i PDF delle lezioni (con il testo, come le slide) o file .txt: restano su questo dispositivo. Quando fai una domanda, a {APP.nome} arrivano solo i passaggi giusti, e lui risponde da lì citando file e pagina. Se negli appunti non c&apos;è, te lo dice.</p>

      <div className="ps-row" style={{ marginTop: 8 }}>
        <label>materia <select value={materia} onChange={(e) => setMateria(e.target.value)}><option value="">tutte</option>{materie.map((m) => <option key={m}>{m}</option>)}</select></label>
        <button type="button" className="uni-add-btn" onClick={() => fileRef.current?.click()} disabled={!!carico}>{carico ? `Leggo ${carico.nome}… ${carico.i}/${carico.n}` : "+ carica appunti"}</button>
        <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" multiple style={{ display: "none" }} onChange={carica} />
        <span className="dim" style={{ fontSize: "12px" }}>{docs.length ? `${docs.length} file · ${pagineTot} pagine` : "nessun file caricato"}</span>
      </div>
      {materia === "" && docs.length > 0 && <span className="dim" style={{ fontSize: "11.5px" }}>I nuovi file vanno nella materia «{materie[0] || "Generale"}»: scegli una materia prima di caricare per cambiarla.</span>}

      {docs.length > 0 && (
        <ul className="app-docs">
          {docs.map((d) => <li key={d.id}><span><b>{d.materia}</b> · {d.nome} <span className="dim">({d.pagine} p.)</span></span><button type="button" className="ps-x" aria-label={`Togli ${d.nome}`} onClick={async () => { await togli(d.id); ricarica(); }}>×</button></li>)}
        </ul>
      )}

      <form className="ps-row" onSubmit={chiedi} style={{ marginTop: 10 }}>
        <input type="text" value={domanda} onChange={(e) => setDomanda(e.target.value)} placeholder="Es. Cosa dice il teorema di Weierstrass?" style={{ flex: "1 1 260px" }} aria-label="Domanda sugli appunti" disabled={docs.length === 0} />
        <button type="submit" className="uni-add-btn" disabled={attesa || !domanda.trim() || docs.length === 0}>{attesa ? "Cerco…" : "Chiedi"}</button>
        <button type="button" className="ps-ghost" onClick={fammiUnaDomanda} disabled={attesa || docs.length === 0}>Fammi una domanda</button>
      </form>
      {errore && <p className="agent-fail">{errore}</p>}

      {risposta && (
        <div className="app-risposta">
          <div style={{ whiteSpace: "pre-wrap" }}>{risposta.testo}</div>
          {risposta.fonti.length > 0 && <div className="dim" style={{ fontSize: "12px", marginTop: 6 }}>Passaggi letti: {risposta.fonti.join(" · ")}</div>}
        </div>
      )}
      {quiz && (
        <div className="app-risposta">
          <p className="rip-testo">{quiz.domanda}</p>
          {!quiz.mostra ? <button type="button" className="uni-add-btn" onClick={() => setQuiz({ ...quiz, mostra: true })}>Mostra la risposta</button> : (
            <>
              <div>{quiz.risposta} <span className="dim">[{quiz.fonte}]</span></div>
              <div className="ps-row" style={{ marginTop: 8 }}>
                <button type="button" className="ps-ghost" onClick={aggiungiAlRipasso}>Metti nelle carte del ripasso</button>
                <button type="button" className="ps-ghost" onClick={fammiUnaDomanda}>Un&apos;altra</button>
                {msg && <span className="dim">{msg}</span>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
