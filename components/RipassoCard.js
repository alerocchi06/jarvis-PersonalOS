"use client";

import { useState } from "react";
import { nuovaCarta, ripassa, anteprima, daRipassare, riepilogo } from "@/lib/fsrs";
import { getTodayKey } from "@/lib/date";

// Il ripasso a ripetizione (algoritmo FSRS, lib/fsrs.js): gli argomenti da ricordare sono "carte"; ognuna
// torna quando sta per essere dimenticata. Ogni carta ha una domanda e la risposta (le scrive Groq, gratis),
// tu rispondi a mente, guardi la risposta e dici com'è andata: l'intervallo successivo si calcola da lì.
// Le carte vengono dagli argomenti d'esame e da quello che l'interrogazione simulata dice di ripassare.
const oggi = () => getTodayKey();
const gg = (n) => (n <= 1 ? "1 giorno" : n < 30 ? `${n} giorni` : `${Math.round(n / 30)} ${Math.round(n / 30) === 1 ? "mese" : "mesi"}`);
const BTN = [[1, "Di nuovo"], [2, "Difficile"], [3, "Bene"], [4, "Facile"]];

export default function RipassoCard({ university, persist, subjects }) {
  const carte = university.ripasso || [];
  const [sessione, setSessione] = useState(null);           // null | { coda: [id], fatte: n }
  const [mostra, setMostra] = useState(false);
  const [carica, setCarica] = useState(false);
  const [nuovo, setNuovo] = useState({ materia: "", testo: "" });
  const [msg, setMsg] = useState("");
  const t = oggi();
  const r = riepilogo(carte, t);
  const materie = [...new Set([...subjects, ...(university.exams || []).map((e) => e.subject)].filter(Boolean))];
  const corrente = sessione ? carte.find((c) => c.id === sessione.coda[0]) : null;

  // le carte si cambiano sopra l'elenco appena riletto (persist con una funzione, vedi ScreenUniversita): una carta ripassata o
  // aggiunta da un altro dispositivo non si perde
  const cambiaCarte = (cambia) => persist((u) => ({ ...u, ripasso: cambia(u.ripasso || []).slice(0, 300) }));

  function importa() {
    const esistenti = new Set(carte.map((c) => `${c.materia}|${c.testo.toLowerCase()}`));
    const nuove = [];
    for (const e of university.exams || []) for (const topic of e.topics || []) {
      if (topic.done || !topic.text) continue;
      const k = `${e.subject}|${topic.text.trim().slice(0, 160).toLowerCase()}`;
      if (!esistenti.has(k)) { esistenti.add(k); nuove.push(nuovaCarta({ id: crypto.randomUUID(), materia: e.subject, testo: topic.text, oggi: t })); }
    }
    setMsg(nuove.length ? `Aggiunte ${nuove.length} carte dagli argomenti d'esame.` : "Nessun argomento nuovo da importare.");
    if (nuove.length) cambiaCarte((lista) => { const gia = new Set(lista.map((c) => `${c.materia}|${c.testo.toLowerCase()}`)); return [...lista, ...nuove.filter((c) => !gia.has(`${c.materia}|${c.testo.toLowerCase()}`))]; });
  }
  function aggiungi(e) {
    e.preventDefault();
    const m = nuovo.materia || materie[0];
    if (!m || !nuovo.testo.trim()) return;
    const carta = nuovaCarta({ id: crypto.randomUUID(), materia: m, testo: nuovo.testo, oggi: t });
    cambiaCarte((lista) => [...lista, carta]);
    setNuovo({ materia: nuovo.materia, testo: "" });
  }
  async function vai() {
    const coda = daRipassare(carte, t).map((c) => c.id);
    if (!coda.length) return;
    setSessione({ coda, fatte: 0 }); setMostra(false);
    await preparaDomanda(coda[0], carte);
  }
  async function preparaDomanda(id, lista) {
    const c = lista.find((x) => x.id === id);
    if (!c || c.qa) return;
    setCarica(true);
    try {
      const res = await fetch("/api/ripasso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ materia: c.materia, argomento: c.testo }) });
      const d = await res.json();
      // se l'AI non risponde non si salva niente: prima la carta restava senza domanda per sempre (si riprova la volta dopo)
      if (!d.domanda) return;
      const qa = { d: d.domanda, r: d.risposta };
      cambiaCarte((fresche) => fresche.map((x) => (x.id === id ? { ...x, qa } : x)));
    } catch {} finally { setCarica(false); }
  }
  async function vota(g) {
    const c = corrente;
    const aggiornata = ripassa(c, g, t);
    const lista = carte.map((x) => (x.id === c.id ? aggiornata : x));
    const coda = sessione.coda.slice(1);
    // chi hai sbagliato torna alla fine della sessione di oggi
    const nuovaCoda = g === 1 ? [...coda, c.id] : coda;
    cambiaCarte((fresche) => fresche.map((x) => (x.id === c.id ? aggiornata : x)));
    setMostra(false);
    if (!nuovaCoda.length || (g === 1 && coda.length === 0 && sessione.fatte > 40)) { setSessione(null); setMsg("Ripasso finito per oggi. Ottimo lavoro!"); return; }
    setSessione({ coda: nuovaCoda, fatte: sessione.fatte + 1 });
    await preparaDomanda(nuovaCoda[0], lista);
  }

  return (
    <div className="card c12 ripasso">
      <div className="card-head"><h3 className="card-title">Ripasso a ripetizione</h3></div>

      {!sessione && (
        <>
          <p className="dim" style={{ fontSize: "12.5px" }}>Gli argomenti tornano quando stanno per essere dimenticati (algoritmo FSRS, quello di Anki). Rispondi a mente, guardi la risposta e dici com&apos;è andata: così il ripasso è breve ma fissa davvero.</p>
          <div className="rip-num">
            <div><b>{r.oggi}</b><span>da ripassare oggi</span></div>
            <div><b>{r.domani}</b><span>domani</span></div>
            <div><b>{r.totale}</b><span>carte in tutto</span></div>
          </div>
          <div className="ps-row">
            <button type="button" className="uni-add-btn" onClick={vai} disabled={r.oggi === 0}>{r.oggi ? `Ripassa ora (${Math.min(r.oggi, 20)})` : "Niente da ripassare oggi"}</button>
            <button type="button" className="ps-ghost" onClick={importa}>Importa gli argomenti d&apos;esame</button>
            {msg && <span className="dim">{msg}</span>}
          </div>
          <form className="ps-row" onSubmit={aggiungi} style={{ marginTop: 8 }}>
            <select value={nuovo.materia || materie[0] || ""} onChange={(e) => setNuovo({ ...nuovo, materia: e.target.value })} aria-label="Materia">{materie.map((m) => <option key={m}>{m}</option>)}</select>
            <input type="text" placeholder="Un argomento da ricordare (es. Teorema di Weierstrass)" value={nuovo.testo} onChange={(e) => setNuovo({ ...nuovo, testo: e.target.value })} style={{ flex: "1 1 220px" }} />
            <button type="submit" className="ps-ghost" disabled={!nuovo.testo.trim() || materie.length === 0}>+ carta</button>
          </form>
        </>
      )}

      {sessione && corrente && (
        <div className="rip-sessione">
          <div className="dim" style={{ fontSize: "12px" }}>{corrente.materia} · ancora {sessione.coda.length} {sessione.coda.length === 1 ? "carta" : "carte"}</div>
          <p className="rip-testo">{carica && !corrente.qa ? "Preparo la domanda…" : corrente.qa ? corrente.qa.d : `Spiega con parole tue: ${corrente.testo}`}</p>
          {!mostra ? (
            <button type="button" className="uni-add-btn" onClick={() => setMostra(true)} disabled={carica && !corrente.qa}>Mostra la risposta</button>
          ) : (
            <>
              <div className="int-feedback">{corrente.qa ? corrente.qa.r : `Controlla sui tuoi appunti: ${corrente.testo}`}</div>
              <div className="rip-voti">
                {(() => { const a = anteprima(corrente, t); return BTN.map(([g, nome]) => <button type="button" key={g} className={`v${g}`} onClick={() => vota(g)}>{nome}<small>{gg(a[g])}</small></button>); })()}
              </div>
            </>
          )}
          <button type="button" className="ps-ghost" onClick={() => setSessione(null)} style={{ alignSelf: "flex-start" }}>Finisci per ora</button>
        </div>
      )}
    </div>
  );
}
