"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import CasaPixel from "@/components/CasaPixel";
import { AGENT_LIST } from "@/lib/agents";
import { aggiungi, CATALOGO } from "@/lib/casaArredo";
import { roomRect } from "@/lib/casaPixel";

// Pagina di PROVA della casa pixel, solo in sviluppo (in produzione non esiste:
// 404). Sta sotto /login perché quel percorso è pubblico — serve a vederla e a
// provarla (anche con Playwright) senza dover entrare nell'app.
export default function ProvaCasa() {
  if (process.env.NODE_ENV === "production") notFound();
  const [state, setState] = useState({});
  const [bubbles, setBubbles] = useState({});
  const [arredo, setArredo] = useState([]);
  const [tipo, setTipo] = useState("pianta");
  const [edit, setEdit] = useState(false);
  const [vita, setVita] = useState(null);   // ?vita=ufo|cometa|...: tutta la "vita" della casa accesa (lib/casaVita.js)
  function work(id) {
    setState((s) => ({ ...s, [id]: "work" }));
    setBubbles((b) => ({ ...b, [id]: `${id} legge i dati…` }));
  }
  function meet(id) {
    setState((s) => ({ ...s, [id]: "meet" }));
    setBubbles((b) => ({ ...b, [id]: "dice la sua" }));
  }
  function done(id) {
    setState((s) => ({ ...s, [id]: "done" }));
    setBubbles((b) => ({ ...b, [id]: null }));
  }
  return (
    <main style={{ background: "#06070b", minHeight: "100vh", padding: 16, color: "#f4efe6", fontFamily: "system-ui" }}>
      <div className="jm-stage casa" style={{ margin: "0 auto" }}><CasaPixel agentState={state} bubbles={bubbles} arredo={arredo} vita={vita ? { scatoloni: 5, libri: 9, bandiera: true, festa: true, ospiti: ["A", "B", "C"], raro: { tipo: vita, nome: vita } } : null} edit={edit} onEdit={(x, y) => setArredo((l) => aggiungi(l, tipo, x, y, crypto.randomUUID()))} /></div>
      <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 8 }}>
        {["ufo", "cometa", "arcobaleno", "fungo", "tesoro"].map((t) => <button key={t} type="button" data-vita={t} onClick={() => setVita(t)}>{t}</button>)}
        <button type="button" data-testid="edit" onClick={() => setEdit((v) => !v)}>{edit ? "finito" : "arreda"}</button>
        {CATALOGO.map((c) => <button key={c.tipo} type="button" data-tipo={c.tipo} onClick={() => setTipo(c.tipo)}>{c.icona}</button>)}
      </div>
      <div id="controlli" style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", marginTop: 16 }}>
        {AGENT_LIST.map((a) => (
          <span key={a.id} style={{ display: "inline-flex", gap: 2 }}>
            <button type="button" data-agent={a.id} data-act="work" onClick={() => work(a.id)}>{a.icona} lavora</button>
            <button type="button" data-agent={a.id} data-act="meet" onClick={() => meet(a.id)}>riunione</button>
            <button type="button" data-agent={a.id} data-act="done" onClick={() => done(a.id)}>fatto</button>
          </span>
        ))}
      </div>
    </main>
  );
}
