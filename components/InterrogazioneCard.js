"use client";

import { useRef, useState } from "react";
import { DOMANDE, votoFinale, etichettaVoto } from "@/lib/interrogazione";
import { speak, stopSpeaking, unlockAudioPlayback } from "@/lib/speech";
import { getTodayKey } from "@/lib/date";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { nuovaCarta } from "@/lib/fsrs";
import { APP } from "@/lib/app";

// L'interrogazione simulata: Jarvis fa il professore (Groq, gratis). Una domanda alla volta,
// rispondi scrivendo o a voce; dopo ogni risposta un voto e un commento, alla fine il voto
// in trentesimi e cosa ripassare (che puoi mettere nei task). I risultati restano in
// university.interrogazioni. Logica pura: lib/interrogazione.js; rotta: /api/interroga.
const oggi = () => getTodayKey();

export default function InterrogazioneCard({ university, persist, subjects }) {
  const materie = [...new Set([...subjects, ...(university.exams || []).map((e) => e.subject), ...((university.studyPlan?.materie || []).map((m) => m.nome))].filter(Boolean))];
  const [fase, setFase] = useState("scelta");               // scelta | corso | fine
  const [materia, setMateria] = useState("");
  const [storia, setStoria] = useState([]);                 // [{ domanda, risposta, voto, feedback }]
  const [domanda, setDomanda] = useState("");
  const [risposta, setRisposta] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState("");
  const [ultimo, setUltimo] = useState(null);               // { voto, feedback } dell'ultima risposta
  const [finale, setFinale] = useState(null);
  const [voce, setVoce] = useState(true);
  const [ascolto, setAscolto] = useState(false);
  const [msg, setMsg] = useState("");
  const recRef = useRef(null);
  const mat = materia || materie[0] || "";

  const argomenti = () => {
    const ex = (university.exams || []).filter((e) => e.subject === mat).flatMap((e) => (e.topics || []).filter((t) => !t.done).map((t) => t.text));
    return ex.slice(0, 20);
  };

  async function turno(nuovaStoria) {
    setAttesa(true); setErrore("");
    try {
      const r = await fetch("/api/interroga", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ materia: mat, argomenti: argomenti(), storia: nuovaStoria.map((t) => ({ domanda: t.domanda, risposta: t.risposta })) }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "errore");
      const voti = [...nuovaStoria.map((t) => t.voto), d.voto].filter((v) => v != null);
      if (nuovaStoria.length) setUltimo({ voto: d.voto, feedback: d.feedback });
      const completa = nuovaStoria.map((t, i) => (i === nuovaStoria.length - 1 ? { ...t, voto: d.voto, feedback: d.feedback } : t));
      setStoria(completa);
      if (d.finale) {
        const v30 = votoFinale(completa.map((t) => t.voto));
        setFinale({ ...d.finale, voto30: v30 });
        setFase("fine");
        if (voce) speak(`${d.feedback} Voto finale: ${v30}. ${d.finale.giudizio || ""}`);
        const registro = { data: oggi(), materia: mat, voto30: v30, daRipassare: d.finale.da_ripassare };
        // quello da ripassare diventa carte del ripasso a ripetizione (senza doppioni)
        const carte = university.ripasso || [];
        const gia = new Set(carte.map((c) => `${c.materia}|${c.testo.toLowerCase()}`));
        const t = getTodayKey();
        const nuove = (d.finale.da_ripassare || []).filter((x) => !gia.has(`${mat}|${x.trim().slice(0, 160).toLowerCase()}`)).map((x) => nuovaCarta({ id: crypto.randomUUID(), materia: mat, testo: x, oggi: t }));
        persist((u) => {
          const presenti = new Set((u.ripasso || []).map((c) => `${c.materia}|${c.testo.toLowerCase()}`));
          return { ...u, interrogazioni: [registro, ...(u.interrogazioni || [])].slice(0, 20), ripasso: [...(u.ripasso || []), ...nuove.filter((c) => !presenti.has(`${c.materia}|${c.testo.toLowerCase()}`))].slice(0, 300) };
        });
      } else {
        setDomanda(d.domanda);
        if (voce) speak(`${nuovaStoria.length && d.feedback ? `${d.feedback} ` : ""}${d.domanda}`);
      }
      return voti;
    } catch (e) {
      setErrore(e.message || "Qualcosa non va: riprova.");
    } finally {
      setAttesa(false);
    }
  }

  async function inizia() {
    unlockAudioPlayback();
    setStoria([]); setUltimo(null); setFinale(null); setRisposta(""); setMsg("");
    setFase("corso");
    await turno([]);
  }
  async function invia() {
    const r = risposta.trim();
    if (!r || attesa) return;
    stopSpeaking();
    try { recRef.current?.abort(); } catch {}   // la dettatura accesa riscriveva la risposta appena inviata nella casella
    const nuova = [...storia.filter((t) => t.risposta !== undefined), { domanda, risposta: r }];
    setRisposta("");
    // se l'invio non riesce (rete, AI ferma) la risposta scritta torna nella casella: prima si perdeva
    if ((await turno(nuova)) === undefined) setRisposta(r);
  }
  function dettatura() {
    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) { setErrore("Questo browser non sa ascoltare: scrivi la risposta."); return; }
    if (ascolto) { try { recRef.current?.stop(); } catch {} return; }
    stopSpeaking();
    const rec = new SR();
    rec.lang = "it-IT"; rec.interimResults = true; rec.continuous = true;
    rec.onstart = () => setAscolto(true);
    rec.onresult = (e) => setRisposta(Array.from(e.results).map((x) => x[0].transcript).join(" "));
    rec.onerror = () => setAscolto(false);
    rec.onend = () => setAscolto(false);
    recRef.current = rec;
    try { rec.start(); } catch { setAscolto(false); }
  }
  // un ref, non lo stato: due tocchi ravvicinati arrivano prima che React ridisegni, e creavano i task due volte
  const neiTaskRef = useRef(false);
  async function neiTask() {
    if (neiTaskRef.current) return;
    neiTaskRef.current = true;
    let n = 0;
    for (const a of finale?.da_ripassare || []) {
      const r = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: `Ripassare ${mat}: ${a}`, note: "Dall'interrogazione simulata" }) }).catch(() => null);
      if (r?.ok) n++;
    }
    if (n) notifyCapture();
    setMsg(n ? `Aggiunti ${n} task di ripasso.` : "Non sono riuscito ad aggiungerli.");
    if (!n) neiTaskRef.current = false;   // riuscito: resta bloccato (i task ci sono già); fallito: si può riprovare
  }
  function esci() { stopSpeaking(); try { recRef.current?.stop(); } catch {} setFase("scelta"); setStoria([]); setDomanda(""); setErrore(""); }

  const numero = storia.filter((t) => t.risposta !== undefined).length + (fase === "corso" ? 1 : 0);
  return (
    <div className="card c12 interroga">
      <div className="card-head"><h3 className="card-title">Interrogazione simulata</h3></div>

      {fase === "scelta" && (
        <>
          <span className="dim" style={{ fontSize: "12.5px" }}>{APP.nome} fa il professore: {DOMANDE} domande sulla materia, una alla volta. Rispondi a voce o scrivendo, e alla fine ti dà un voto in trentesimi e cosa ripassare.</span>
          {materie.length === 0 ? <p className="dim">Aggiungi prima una materia (orario, esame o piano di studio).</p> : (
            <div className="ps-row" style={{ marginTop: 10 }}>
              <label>materia <select value={mat} onChange={(e) => setMateria(e.target.value)}>{materie.map((m) => <option key={m}>{m}</option>)}</select></label>
              <label><input type="checkbox" checked={voce} onChange={(e) => setVoce(e.target.checked)} /> leggi le domande a voce</label>
              <button type="button" className="uni-add-btn" onClick={inizia}>Inizia</button>
              {argomenti().length > 0 && <span className="dim" style={{ fontSize: "12px" }}>Sugli argomenti ancora da fare: {argomenti().slice(0, 3).join(", ")}{argomenti().length > 3 ? "…" : ""}</span>}
            </div>
          )}
          {(university.interrogazioni || []).length > 0 && (
            <ul className="int-storico">
              {(university.interrogazioni || []).slice(0, 5).map((x, i) => <li key={i}><b>{x.materia}</b> · {x.data} · {etichettaVoto(x.voto30)}{x.daRipassare?.length ? ` · da ripassare: ${x.daRipassare.join(", ")}` : ""}</li>)}
            </ul>
          )}
        </>
      )}

      {fase === "corso" && (
        <div className="int-corso">
          <div className="dim" style={{ fontSize: "12px" }}>{mat} · domanda {Math.min(numero, DOMANDE)} di {DOMANDE}</div>
          {ultimo && ultimo.feedback && <div className="int-feedback"><b>{ultimo.voto != null ? `${ultimo.voto}/10` : ""}</b> {ultimo.feedback}</div>}
          {attesa && !domanda ? <p className="dim">Il professore sta pensando…</p> : <p className="int-domanda">{domanda}</p>}
          <textarea value={risposta} onChange={(e) => setRisposta(e.target.value)} placeholder="La tua risposta…" rows={4} disabled={attesa} aria-label="La tua risposta" />
          <div className="ps-row">
            <button type="button" className={`ps-ghost${ascolto ? " on" : ""}`} onClick={dettatura} aria-pressed={ascolto}>{ascolto ? "● Ti ascolto" : "🎙 Rispondi a voce"}</button>
            <span style={{ flex: 1 }} />
            <button type="button" className="ps-ghost" onClick={esci}>Esci</button>
            <button type="button" className="uni-add-btn" onClick={invia} disabled={attesa || !risposta.trim()}>{attesa ? "Valuto…" : "Rispondi"}</button>
          </div>
          {errore && <p className="agent-fail">{errore}</p>}
        </div>
      )}

      {fase === "fine" && finale && (
        <div className="int-fine">
          <p className="int-voto">{etichettaVoto(finale.voto30)}</p>
          {ultimo?.feedback && <div className="int-feedback"><b>{ultimo.voto != null ? `${ultimo.voto}/10` : ""}</b> {ultimo.feedback}</div>}
          {finale.giudizio && <p>{finale.giudizio}</p>}
          {finale.punti_forti.length > 0 && <p><b>Bene:</b> {finale.punti_forti.join(" · ")}</p>}
          {finale.da_ripassare.length > 0 && <p><b>Da ripassare:</b> {finale.da_ripassare.join(" · ")}</p>}
          <div className="ps-row">
            {finale.da_ripassare.length > 0 && <button type="button" className="ps-ghost" onClick={neiTask}>Metti il ripasso nei task</button>}
            {finale.da_ripassare.length > 0 && <span className="dim" style={{ fontSize: "12px" }}>(sono già nelle carte del ripasso)</span>}
            <span style={{ flex: 1 }} />
            <button type="button" className="uni-add-btn" onClick={() => setFase("scelta")}>Fine</button>
          </div>
          {msg && <span className="dim">{msg}</span>}
        </div>
      )}
    </div>
  );
}
