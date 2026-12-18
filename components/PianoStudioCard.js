"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { pianoDaUniversita, studioDelGiorno, frasiPerTask, fattiDopoToggle, esamiPerMateria } from "@/lib/pianoStudio";
import { proteggiPiano, applicaOperazioni, descriviOperazione } from "@/lib/pianoStudioModifica";
import { useTrascina } from "@/lib/useTrascina";
import { useBozzaPiano } from "@/lib/useBozzaPiano";
import { DAY_SHORT, DAY_NAMES, wd, shortDate, giornoPiu, giornoCorto } from "./pianoStudio/date";
import { Voce, Tracce } from "./pianoStudio/Voce";
import SchedaVoce from "./pianoStudio/SchedaVoce";
import CalendarioSettimana from "./pianoStudio/CalendarioSettimana";
import NuovaVoce from "./pianoStudio/NuovaVoce";
import SpostaGiorno from "./pianoStudio/SpostaGiorno";
import IncollaPiano from "./pianoStudio/IncollaPiano";
import Avanzamento from "./pianoStudio/Avanzamento";
import { getTodayKey } from "@/lib/date";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { useTelefono } from "@/lib/useTelefono";
import { useDueTocchi } from "@/lib/dueTocchi";

// Il piano di studio come un calendario a mano: per ogni giorno cosa studiare di ogni
// materia (File di Fisica, pagine di Analisi, settimane di Algebra...), con ripassi,
// simulazioni e il tema d'esame completo negli ultimi giorni. Lo calcola lib/pianoStudio.js
// (nessuna AI, nessuna rete). Le impostazioni stanno in university.studyPlan (lo stesso
// jsonb del profilo: nessuna migrazione).
const todayKey = () => getTodayKey();

const EMPTY = { da: "", a: "", giorniRipasso: 10, materie: [] };

export default function PianoStudioCard({ university, persist: scrivi, subjects, colorOf }) {
  const saved = university.studyPlan || null;
  const storico = university.storicoPiano || [];
  const [recupero, setRecupero] = useState(false);
  function persist(next, aggiorna, modificaPuntuale = false) {
    return scrivi(next, (u) => proteggiPiano(u, aggiorna(u), modificaPuntuale ? u.studyPlan : saved, Date.now()));
  }
  async function ripristina(copia) {
    if (recupero || !dueTocchi.chiedi(copia.istante)) return;
    setRecupero(true);
    const cambia = (u) => ({ ...u, studyPlan: copia.piano });
    if (await persist(cambia(university), cambia)) {
      setUltimo(null);
      setFiltro("");
      setSoloDaFare(false);
      setMsg("Piano ripristinato.");
    }
    setRecupero(false);
  }
  const lastExam = (university.exams || []).map((e) => e.date).filter(Boolean).sort().at(-1) || "";
  const tel = useTelefono();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState("");
  const [aperte, setAperte] = useState([]); // settimane lontane aperte a mano (indice)
  const plan = saved && saved.da && saved.a && saved.materie?.length ? saved : null;

  const oggi = todayKey();
  // il piano arriva fino al giorno dell'esame (anche oltre "al"): gli esami li prende dall'università, o dal giorno scritto sulla materia
  const esami = useMemo(() => (plan ? esamiPerMateria(plan.materie, university.exams, oggi) : {}), [plan, university.exams, oggi]);
  const calcola = (p) => pianoDaUniversita(p, null, oggi, esami);
  const pianoSalvato = useMemo(() => (plan ? calcola(plan) : null), [plan, oggi, esami]); // eslint-disable-line react-hooks/exhaustive-deps

  const [aperta, setAperta] = useState(null);   // la voce con la scheda aperta (matita): { k, v }
  const [annuncio, setAnnuncio] = useState("");    // per i lettori di schermo (spostamenti da tastiera, bozza salvata)
  const [nuovaIn, setNuovaIn] = useState(null);    // il giorno su cui si scrive una voce nuova (A1)
  const [spostaDa, setSpostaDa] = useState(null);  // il giorno di cui spostare tutte le voci da fare in una mossa
  const [incolla, setIncolla] = useState(false);   // la scheda "incolla un piano scritto" (A4)
  // il filtro per materia (A2) e "solo da fare": ricordati sul dispositivo
  const [filtro, setFiltroStato] = useState(() => { try { return localStorage.getItem("jarvis:piano-filtro") || ""; } catch { return ""; } });
  const setFiltro = (m) => { setFiltroStato(m); try { if (m) localStorage.setItem("jarvis:piano-filtro", m); else localStorage.removeItem("jarvis:piano-filtro"); } catch {} };
  const [soloDaFare, setSoloDaFareStato] = useState(() => { try { return localStorage.getItem("jarvis:piano-solo-da-fare") === "1"; } catch { return false; } });
  const setSoloDaFare = (on) => { setSoloDaFareStato(on); try { if (on) localStorage.setItem("jarvis:piano-solo-da-fare", "1"); else localStorage.removeItem("jarvis:piano-solo-da-fare"); } catch {} };
  const ctx = useMemo(() => ({ oggi, da: plan?.da, fine: pianoSalvato?.fine, esami, liberi: plan?.liberi || [] }), [oggi, plan, pianoSalvato, esami]);
  // la bozza (modifiche non salvate, ripresa, Salva, Annulla il salvataggio): lib/useBozzaPiano.js
  const { ops, setOps, planVisto, erroreBozza, setErroreBozza, salvando, ripresa, setRipresa, ultimo, setUltimo, aggiungi, aggiungiTutte, salvaBozza, annullaSalvataggio, primaLaBozza } = useBozzaPiano({ plan, ctx, oggi, university, persist, annuncia: setAnnuncio });
  const piano = useMemo(() => (planVisto && ops.length ? calcola(planVisto) : pianoSalvato), [planVisto, ops, pianoSalvato]); // eslint-disable-line react-hooks/exhaustive-deps
  const modificabile = Boolean(piano?.aMano);
  const filtroValido = filtro && plan?.materie?.some((m) => m.nome === filtro) ? filtro : "";
  const pianoMostrato = useMemo(() => {
    if (!piano || (!filtroValido && !soloDaFare)) return piano;
    return {
      ...piano,
      giorni: Object.fromEntries(
        Object.entries(piano.giorni).map(([k, vs]) => [
          k,
          vs.filter((v) => v.tipo === "lezione" || ((!filtroValido || v.materia === filtroValido) && (!soloDaFare || v.stato !== "fatto"))),
        ]),
      ),
    };
  }, [piano, filtroValido, soloDaFare]);

  // l'operazione che farebbe un rilascio: una voce su un giorno (sposta) o nel cestino (togli), un giorno su un altro (scambia)
  const opPer = (dato, z) => {
    if (dato.tipo === "giorno") return z.tipo === "giorno" && z.k !== dato.k ? { tipo: "scambia", a: dato.k, b: z.k } : null;
    const base = { da: dato.da, materia: dato.materia, testo: dato.testo };
    if (z.tipo === "cestino") return { tipo: "togli", ...base };
    if (z.tipo === "giorno") return { tipo: "sposta", ...base, a: z.k, fascia: z.fascia || dato.fascia };
    return null;
  };
  const t = useTrascina({
    valuta: (dato, z) => {
      if (z.tipo === "freccia") return dato.tipo === "giorno" ? "Lascia su un giorno" : "Tieni qui: cambia settimana";
      if (dato.tipo === "giorno" && z.tipo === "giorno" && z.k === dato.k) return "È lo stesso giorno";
      if (dato.tipo !== "giorno" && z.tipo === "giorno" && z.k === dato.mostrato && (z.fascia || dato.fascia) === dato.fascia) return "È già qui";
      const op = opPer(dato, z);
      if (!op) return "Qui no";
      return applicaOperazioni(plan, [...ops, op], ctx).errore || true;
    },
    rilascia: (dato, z) => {
      const op = opPer(dato, z);
      const e = op ? aggiungi(op) : "Qui no";
      if (e) setErroreBozza(e);
    },
  });
  // Anteprima mentre trascini: sopra un giorno che va bene, quali ALTRE voci cambierebbero giorno se lasci lì
  const anteprima = useMemo(() => {
    const z = t.datiSopra;
    if (!t.trascinato || !z || !plan) return null;
    const op = opPer(t.trascinato, z);
    if (!op) return null;
    const r = applicaOperazioni(plan, [...ops, op], ctx);
    if (r.errore) return null;
    const dopo = calcola(r.plan);
    const posti = (pp) => {
      const m = new Map();
      for (const [k, vs] of Object.entries(pp.giorni)) for (const v of vs) if (v.tipo === "manuale" && v.stato === "da fare") m.set(`${v.materia}|${v.testo}`, k);
      return m;
    };
    const a = posti(piano), b = posti(dopo);
    const mossa = t.trascinato.tipo === "giorno" ? null : `${t.trascinato.materia}|${t.trascinato.testo}`;
    const cambi = [];
    for (const [id, k] of a) if (id !== mossa && b.has(id) && b.get(id) !== k && (t.trascinato.tipo !== "giorno" || (k !== t.trascinato.k && k !== z.k))) cambi.push({ id, da: k, a: b.get(id) });
    return { cambi };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.trascinato, t.datiSopra, plan, ops, ctx, piano]);

  // da tastiera (Alt+frecce sulla voce): al primo giorno prima/dopo dove la voce può stare, o fra mattina e pomeriggio
  function spostaDaTastiera(dato, tasto) {
    const base = { da: dato.da, materia: dato.materia, testo: dato.testo };
    let op = null;
    if (tasto === "ArrowUp" || tasto === "ArrowDown") {
      const fascia = tasto === "ArrowUp" ? "mattina" : "pomeriggio";
      if (fascia !== dato.fascia) op = { tipo: "sposta", ...base, a: dato.mostrato, fascia };
    } else {
      const passo = tasto === "ArrowLeft" ? -1 : 1;
      for (let k = giornoPiu(dato.mostrato, passo), n = 0; n < 60 && piano.giorni[k]; k = giornoPiu(k, passo), n++) {
        const prova = { tipo: "sposta", ...base, a: k, fascia: dato.fascia };
        if (!applicaOperazioni(plan, [...ops, prova], ctx).errore) { op = prova; break; }
      }
    }
    if (!op) { setAnnuncio(`${dato.materia} ${dato.testo}: non c'è un posto lì.`); return; }
    const e = aggiungi(op);
    setAnnuncio(e ? `Non spostata: ${e}` : `Spostata: ${descriviOperazione(op)}. Da salvare.`);
  }

  // sul computer, trascinando sopra "N settimane dopo/prima" per un attimo, la settimana si apre
  useEffect(() => {
    if (!t.trascinato || !/^chiusa\|/.test(t.sopra || "")) return undefined;
    const i = Number(t.sopra.split("|")[1]);
    const id = setTimeout(() => setAperte((a) => [...new Set([...a, i])]), 650);
    return () => clearTimeout(id);
  }, [t.trascinato, t.sopra]);
  // una voce saltata dice dove è finita ("saltato → mer 25"), quella spostata da dove viene ("dal 24 nov"): scritto, non solo al passaggio del mouse
  const dove = useMemo(() => {
    const m = new Map();
    if (piano) for (const [k, vs] of Object.entries(piano.giorni)) for (const v of vs) if (v.spostata && v.origine) m.set(`${v.materia}|${v.testo}|${v.origine}`, k);
    return m;
  }, [piano]);

  // un tocco sulla data rende il giorno libero (o lo rimette normale): le voci di quel giorno passano al prossimo posto delle loro materie
  // (la modifica si rifà sul piano riletto dal server: una spunta data intanto da un altro dispositivo non si perde)
  async function toggleLibero(k) {
    const base = planVisto;
    if (ops.some(op => op.daIncolla)) {
      setErroreBozza("Prima salva o scarta le voci incollate.");
      return;
    }
    if (!(await primaLaBozza())) return;
    const metti = !(base.liberi || []).includes(k);
    const conLibero = (p) => { const l = (p.liberi || []).filter((x) => x !== k); return { ...p, liberi: metti ? [...l, k].sort() : l }; };
    persist({ ...university, studyPlan: conLibero(base) }, (u) => { if (!u.studyPlan) throw new Error("piano sparito"); return { ...u, studyPlan: conLibero(u.studyPlan) }; }, true);
  }

  // un tocco su un passo lo segna fatto (o lo toglie): le unità fatte si salvano come intervalli
  async function toggleVoce(k, v) {
    const base = planVisto;
    if (ops.some(op => op.daIncolla)) {
      setErroreBozza("Prima salva o scarta le voci incollate.");
      return;
    }
    if (!(await primaLaBozza())) return;
    persist({ ...university, studyPlan: { ...base, fatti: fattiDopoToggle(base.fatti, k, v) } }, (u) => { if (!u.studyPlan) throw new Error("piano sparito"); return { ...u, studyPlan: { ...u.studyPlan, fatti: fattiDopoToggle(u.studyPlan.fatti, k, v) } }; }, true);
  }

  const dueTocchi = useDueTocchi();   // "Elimina il piano" e "Torna al calcolo automatico" cancellano le voci scritte: due tocchi
  const [mancante, setMancante] = useState("");
  function startEdit() {
    setMancante("");
    setDraft(saved ? { ...EMPTY, ...saved, materie: saved.materie.map((m) => ({ ...m })) } : { ...EMPTY, da: oggi, a: lastExam || "", materie: subjects.slice(0, 3).map((nome) => ({ id: crypto.randomUUID(), nome, unita: 10, etichetta: "Lezione", giorni: [0, 1, 2, 3, 4], nota: "" })) });
    setEditing(true);
  }
  function setMateria(id, patch) { setDraft((d) => ({ ...d, materie: d.materie.map((m) => (m.id === id ? { ...m, ...patch } : m)) })); }
  function toggleGiorno(id, g) {
    setDraft((d) => ({ ...d, materie: d.materie.map((m) => (m.id !== id ? m : { ...m, giorni: m.giorni.includes(g) ? m.giorni.filter((x) => x !== g) : [...m.giorni, g].sort() })) }));
  }
  function save() {
    const materie = draft.materie.filter((m) => m.nome.trim() && Number(m.unita) > 0).map((m) => ({ ...m, nome: m.nome.trim(), unita: Math.floor(Number(m.unita)), etichetta: (m.etichetta || "Unità").trim(), nota: (m.nota || "").trim() }));
    // il modulo cambia solo le impostazioni (periodo, ripasso, materie): si applicano sopra il piano appena riletto, così spunte,
    // giorni liberi, voci scritte a mano, orari e tracce restano quelli veri, anche se cambiati intanto da un altro dispositivo
    const impostazioni = { da: draft.da, a: draft.a, giorniRipasso: Math.max(0, Math.floor(Number(draft.giorniRipasso) || 0)), materie };
    const valido = Boolean(draft.da && draft.a && materie.length);
    // senza date o materie "Genera il piano" cancellava in silenzio quello salvato (spunte e voci scritte comprese)
    if (!valido) { setMancante("Mancano le date o una materia: il piano salvato non è cambiato."); return; }
    const conImpostazioni = (p) => ({ fatti: null, manuali: null, liberi: [], ...(p || {}), ...impostazioni });
    persist({ ...university, studyPlan: conImpostazioni(saved) }, (u) => ({ ...u, studyPlan: conImpostazioni(u.studyPlan) }));
    setEditing(false);
  }
  function remove() { if (!dueTocchi.chiedi("elimina")) return; persist({ ...university, studyPlan: null }, (u) => ({ ...u, studyPlan: null })); setEditing(false); }
  function tornaAlCalcolo() {
    if (!dueTocchi.chiedi("calcolo")) return;
    persist({ ...university, studyPlan: { ...saved, manuali: null } }, (u) => ({ ...u, studyPlan: u.studyPlan ? { ...u.studyPlan, manuali: null } : u.studyPlan }));
    setEditing(false);
  }

  async function oggiNeiTask() {
    const frasi = frasiPerTask(piano, oggi, oggi);
    if (!frasi.length) { setMsg("Oggi non c'è niente da studiare."); return; }
    let ok = 0;
    for (const { frase } of frasi) {
      const r = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: frase.replace(/ entro \d{4}-\d{2}-\d{2}$/, ""), note: "Dal piano di studio" }) }).catch(() => null);
      if (r?.ok) ok++;
    }
    if (ok) notifyCapture();
    setMsg(ok === frasi.length ? `Aggiunti ${ok} task per oggi.` : `Aggiunti ${ok} task su ${frasi.length}.`);
  }

  // le settimane da mostrare, lunedì → domenica
  const settimane = useMemo(() => {
    if (!piano) return [];
    const giorni = Object.keys(piano.giorni).sort();
    if (!giorni.length) return [];
    const primo = giorni[0];
    const pad = wd(primo);
    const celle = [...Array(pad).fill(null), ...giorni];
    while (celle.length % 7) celle.push(null);
    return Array.from({ length: celle.length / 7 }, (_, i) => celle.slice(i * 7, i * 7 + 7));
  }, [piano]);

  // la settimana di oggi (o la più vicina): si vedono lei, la precedente e la successiva; le altre si aprono a tocco
  const corrente = useMemo(() => {
    if (!settimane.length) return 0;
    const i = settimane.findIndex((sett) => sett.includes(oggi));
    if (i >= 0) return i;
    return oggi < (settimane[0].find(Boolean) || "") ? 0 : settimane.length - 1;
  }, [settimane, oggi]);
  const riassunto = (sett) => {
    let tot = 0, fatte = 0;
    for (const k of sett) if (k) for (const v of piano.giorni[k] || []) if (v.tipo !== "lezione") { tot++; if (v.stato === "fatto") fatte++; }
    const giorni = sett.filter(Boolean);
    return { tot, fatte, da: giorni[0], a: giorni[giorni.length - 1] };
  };

  return (
    <div className="card c12 pianostudio">
      <div className="card-head">
        <h3 className="card-title">Piano di studio</h3>
        {!editing && <button type="button" className="uni-add-btn ps-incolla-btn" disabled={salvando || recupero} onClick={() => setIncolla(true)}>Incolla</button>}
        <button type="button" className="uni-add-btn" disabled={Boolean(ops.length || salvando || recupero)} onClick={startEdit}>{plan ? "modifica" : "+ crea il piano"}</button>
      </div>
      {incolla && <IncollaPiano plan={plan} ops={ops} ctx={ctx} aggiungiTutte={aggiungiTutte} onChiudi={() => setIncolla(false)} onCrea={() => { setIncolla(false); startEdit(); }} />}
      {!editing && storico.length > 0 && (
        <details className="ps-legenda">
          <summary style={{ minHeight: 40, fontSize: 14, color: "var(--text)", cursor: "pointer" }}>Versioni precedenti ({storico.length})</summary>
          <p>Ultime cinque copie prima delle modifiche. Ripristinare sostituisce solo il piano di studio, spunte comprese.</p>
          {ops.length > 0 && <p>Prima salva o annulla la bozza.</p>}
          {storico.map(({ istante, piano: p }) => (
            <div key={istante} style={{ borderTop: "1px solid var(--border)", paddingBlock: 8 }}>
              <b>{new Date(istante).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Rome" })}</b>
              <div>{p.materie.map(m => m.nome).join(", ")} · {shortDate(p.da)} – {shortDate(p.a)}</div>
              <div>{Object.keys(p.manuali || {}).length ? Object.values(p.manuali).flat().length === 1 ? "Una voce scritta" : Object.values(p.manuali).flat().length + " voci scritte" : "Piano automatico"}</div>
              <button type="button" className="ps-ghost" style={{ minHeight: 40 }} disabled={Boolean(ops.length || salvando || recupero)} onClick={() => ripristina({ istante, piano: p })}>
                {dueTocchi.armato === istante ? "Confermi il ripristino?" : "Ripristina"}
              </button>
            </div>
          ))}
        </details>
      )}

      {!plan && !editing && <span className="dim" style={{ fontSize: "12.5px" }}>Dimmi quanto c'è da studiare per ogni materia (file, pagine, settimane) e fino a quando: ti preparo il calendario giorno per giorno, con ripassi, simulazioni e il tema d'esame completo alla fine.</span>}

      {editing && draft && (
        <div className="ps-form">
          <div className="ps-row">
            <label>dal <input type="date" value={draft.da} onChange={(e) => setDraft({ ...draft, da: e.target.value })} /></label>
            <label>al <input type="date" value={draft.a} onChange={(e) => setDraft({ ...draft, a: e.target.value })} /></label>
            <label title="Gli ultimi giorni, senza studio nuovo: ripassi, simulazioni e temi completi">giorni di ripasso <input type="number" min="0" max="40" value={draft.giorniRipasso} onChange={(e) => setDraft({ ...draft, giorniRipasso: e.target.value })} /></label>
          </div>
          {draft.materie.map((m) => (
            <div className="ps-materia" key={m.id}>
              <div className="ps-m-riga">
                <label className="ps-f ps-f-nome"><span>Materia</span>
                  <input type="text" list="ps-subjects" placeholder="Nome della materia" value={m.nome} onChange={(e) => setMateria(m.id, { nome: e.target.value })} />
                </label>
                <label className="ps-f ps-f-num"><span>Quante</span>
                  <input type="number" min="1" className="ps-num" aria-label="Quante unità" value={m.unita} onChange={(e) => setMateria(m.id, { unita: e.target.value })} />
                </label>
                <label className="ps-f ps-f-et"><span>Si chiamano</span>
                  <input type="text" className="ps-et" placeholder="File / Lezione pp. / Sett." value={m.etichetta} onChange={(e) => setMateria(m.id, { etichetta: e.target.value })} />
                </label>
                <button type="button" className="ps-x ps-m-togli" aria-label={`Togli ${m.nome || "la materia"}`} title="Togli la materia" onClick={() => setDraft({ ...draft, materie: draft.materie.filter((x) => x.id !== m.id) })}>×</button>
              </div>
              <div className="ps-m-riga">
                <div className="ps-f"><span>Giorni di studio</span>
                  <span className="ps-days" role="group" aria-label="Giorni di studio">
                    {DAY_SHORT.map((l, g) => <button type="button" key={g} className={m.giorni.includes(g) ? "on" : ""} aria-pressed={m.giorni.includes(g)} aria-label={DAY_NAMES[g]} onClick={() => toggleGiorno(m.id, g)}>{l}</button>)}
                  </span>
                </div>
                <label className="ps-f"><span>Esame</span>
                  <input type="date" className="ps-esame-in" aria-label="Giorno dell'esame" title="Giorno dell'esame (se vuoto lo prende dagli esami dell'università)" value={m.esame || ""} onChange={(e) => setMateria(m.id, { esame: e.target.value })} />
                </label>
                <div className="ps-f"><span>Importanza</span>
                  <span className="ps-days ps-liv" role="group" aria-label="Importanza della materia" title="Se i giorni non bastano per un esame, le materie meno importanti prestano giorni a quelle più importanti">
                    {[[1, "minima"], [2, "bassa"], [3, "media"], [4, "alta"], [5, "massima"]].map(([v, l]) => <button type="button" key={v} className={(m.importanza || 3) === v ? "on" : ""} aria-pressed={(m.importanza || 3) === v} aria-label={`Importanza ${l}`} title={l} onClick={() => setMateria(m.id, { importanza: v })}>{v}</button>)}
                  </span>
                </div>
              </div>
              <label className="ps-f ps-f-nota"><span>Nota</span>
                <input type="text" className="ps-nota" placeholder="es. Esercizi e Matlab" value={m.nota || ""} onChange={(e) => setMateria(m.id, { nota: e.target.value })} />
              </label>
            </div>
          ))}
          <datalist id="ps-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
          <div className="ps-row">
            <button type="button" className="uni-add-btn" onClick={() => setDraft({ ...draft, materie: [...draft.materie, { id: crypto.randomUUID(), nome: "", unita: 10, etichetta: "Lezione", giorni: [0, 1, 2, 3, 4], nota: "" }] })}>+ materia</button>
            <span style={{ flex: 1 }} />
            {saved?.manuali && <button type="button" className="ps-ghost" onClick={tornaAlCalcolo}>{dueTocchi.armato === "calcolo" ? "Sicuro? Perdi le voci scritte" : "Torna al calcolo automatico"}</button>}
            {saved && <button type="button" className="ps-ghost" onClick={remove}>{dueTocchi.armato === "elimina" ? "Confermi? Resta nello storico" : "Elimina il piano"}</button>}
            <button type="button" className="ps-ghost" onClick={() => setEditing(false)}>Annulla</button>
            <button type="button" className="uni-add-btn" onClick={save}>Genera il piano</button>
          </div>
          {mancante && <p className="dz-bozza-errore" role="alert">{mancante}</p>}
        </div>
      )}

      {plan && piano && !editing && (
        <>
          <div className="ps-today">
            <b>Oggi:</b> {oggi >= plan.da && oggi <= piano.fine ? (piano.liberi.includes(oggi) ? "giorno libero" : studioDelGiorno(piano, oggi).join(" · ") || "giorno libero dallo studio") : "fuori dal periodo del piano"}
            {oggi >= plan.da && oggi <= piano.fine && studioDelGiorno(piano, oggi).length > 0 && <button type="button" className="ps-ghost" onClick={oggiNeiTask}>Mettilo nei task</button>}
            {msg && <span className="dim"> {msg}</span>}
          </div>
          {/* il ritardo ora sta nelle caselle dell'avanzamento ("2 da recuperare"); il riquadro resta solo se non ci sono più giorni */}
          {piano.indietro.some((x) => !x.ridistribuite) && (
            <div className="ps-late" role="status">
              <b>Sei un po' indietro:</b> {piano.indietro.map((x) => `${x.materia} (${x.unita} ${piano.aMano ? (x.unita === 1 ? "cosa da recuperare" : "cose da recuperare") : "unità"})`).join(", ")}.
              {piano.indietro.some((x) => x.ridistribuite) ? " Ho ridistribuito quello che manca sui giorni che restano." : " Non restano giorni di studio: conviene allungare il periodo o togliere qualcosa."}
            </div>
          )}
          {(piano.tagliati?.length > 0 || piano.nonCiStanno?.length > 0 || piano.concentrati?.length > 0) && (
            <div className="ps-late" role="status">
              {(piano.concentrati || []).map((c) => <span key={c.materia}><b>Per far stare {c.materia} prima dell'esame del {shortDate(c.fino)}</b> ho preso in prestito {c.prestiti.map((x) => `${x.giorni} ${x.giorni === 1 ? "giorno" : "giorni"} da ${x.materia}`).join(" e ")}: le loro lezioni scivolano più avanti, ma ci stanno ancora prima dei loro esami. </span>)}
              {piano.tagliati.length > 0 && <span><b>Per fare posto ho tolto:</b> {piano.tagliati.map((v) => `${v.materia} ${v.testo}`).join(", ")}. </span>}
              {piano.nonCiStanno.length > 0 && <span><b>Non c'è più posto per:</b> {piano.nonCiStanno.map((v) => `${v.materia} ${v.testo}`).join(", ")}. Conviene liberare un giorno o allungare il periodo.</span>}
            </div>
          )}
          {/* sul telefono (7 dic 2026) prima oggi e la settimana, le barre delle materie dopo */}
          {!tel && <Avanzamento piano={piano} esami={esami} oggi={oggi} colorOf={colorOf} filtro={filtroValido} onFiltro={setFiltro} ritardi={Object.fromEntries(piano.indietro.map((x) => [x.materia, x.unita]))} />}
          <div className="ps-filtri">
            <button type="button" className={`ps-filtro-btn${soloDaFare ? " on" : ""}`} aria-pressed={soloDaFare} onClick={() => setSoloDaFare(!soloDaFare)}>
              Solo da fare
            </button>
            {filtroValido && <span className="ps-filtro" role="status">Solo <b>{filtroValido}</b> · <button type="button" className="ps-ghost" onClick={() => setFiltro("")}>mostra tutte</button></span>}
          </div>
          {tel ? <CalendarioSettimana piano={pianoMostrato} onNuova={modificabile ? setNuovaIn : null} onSpostaGiorno={modificabile ? setSpostaDa : null} oggi={oggi} colorOf={colorOf} toggleVoce={toggleVoce} toggleLibero={toggleLibero} dove={dove} t={t} onApri={(k, v) => setAperta({ k, v })} modificabile={modificabile} tracce={planVisto?.tracce} onTastiera={spostaDaTastiera} /> : (
          <div className="ps-cal" role="table" aria-label="Calendario di studio">
            <div className="ps-head" role="row">{DAY_NAMES.map((n) => <span key={n} role="columnheader">{n}</span>)}</div>
            {settimane.map((sett, i) => {
              const vicina = Math.abs(i - corrente) <= 1;
              if (!vicina && !aperte.includes(i)) {
                // le settimane lontane e chiuse stanno in UNA freccetta (una per gruppo di settimane vicine tra loro)
                const chiusa = (n) => settimane[n] && Math.abs(n - corrente) > 1 && !aperte.includes(n);
                if (chiusa(i - 1)) return null;
                let fine = i;
                while (chiusa(fine + 1)) fine++;
                const indici = Array.from({ length: fine - i + 1 }, (_, n) => i + n);
                const prima = i < corrente;
                // si apre UNA settimana per volta, quella più vicina a quelle già visibili; le altre restano nella freccetta
                return (
                  <button type="button" key={i} className={`ps-sett-chiusa ps-freccia${t.classe(`chiusa|${prima ? fine : i}`)}`} {...t.zona(`chiusa|${prima ? fine : i}`, { tipo: "freccia" })} aria-expanded="false" onClick={() => setAperte((a) => [...new Set([...a, prima ? fine : i])])}>
                    <i aria-hidden="true">{prima ? "▴" : "▾"}</i>
                    <span>{indici.length === 1 ? "1 settimana" : `${indici.length} settimane`} {prima ? "prima" : "dopo"}</span>
                  </button>
                );
              }
              return (
              <div className="ps-week-wrap" key={i}>
              {!vicina && !(settimane[i - 1] && Math.abs(i - 1 - corrente) > 1 && aperte.includes(i - 1)) && <button type="button" className="ps-sett-apri ps-sett-chiudi" aria-expanded="true" onClick={() => setAperte([])}>▴ {aperte.length === 1 ? "richiudi la settimana aperta" : `richiudi le ${aperte.length} settimane aperte`}</button>}
              <div className="ps-week" role="row">
                {sett.map((k, j) => (
                  <div role="cell" key={j} className={`ps-day${k === oggi ? " today" : ""}${k && k < oggi ? " past" : ""}${!k ? " empty" : ""}${k && piano.liberi.includes(k) ? " libero" : ""}${k && !(pianoMostrato.esami[k] || []).length && !pianoMostrato.giorni[k].some((v) => v.tipo !== "lezione") ? " vuoto" : ""}`}>
                    {k && <button type="button" className="ps-date" aria-pressed={piano.liberi.includes(k)} title={piano.liberi.includes(k) ? "Giorno libero: tocca per rimetterlo normale" : modificabile && k >= oggi ? "Tocca per rendere libero questo giorno; trascinalo su un altro giorno per scambiarli" : "Tocca per rendere libero questo giorno"} {...(modificabile && k >= oggi ? t.sorgente({ tipo: "giorno", k }) : {})} onClick={() => toggleLibero(k)}>{wd(k) === 0 || k === plan.da || k.endsWith("-01") ? shortDate(k) : Number(k.slice(8))}<i className="ps-dn">{DAY_NAMES[wd(k)]}</i></button>}
                    {k && piano.liberi.includes(k) && <span className="ps-libero-tag">libero</span>}
                    {k && modificabile && k >= oggi && !piano.liberi.includes(k) && (
                      <span className="ps-day-azioni">
                        {(piano.giorni[k] || []).some((v) => v.tipo === "manuale" && v.stato === "da fare") && (
                          <button type="button" className="ps-nuova ps-sposta-g" aria-label={`Sposta tutto il ${shortDate(k)}`} title="Sposta tutto il giorno" onClick={() => setSpostaDa(k)}>→</button>
                        )}
                        <button type="button" className="ps-nuova" aria-label={`Nuova voce il ${shortDate(k)}`} title="Nuova voce" onClick={() => setNuovaIn(k)}>+</button>
                      </span>
                    )}
                    {k && (pianoMostrato.esami[k] || []).map((m) => <span key={m} className="ps-esame" style={{ "--bar-color": `var(${colorOf(m)})` }}>Esame {m}</span>)}
                    {k && (() => {
                      const voci = pianoMostrato.giorni[k].filter((v) => v.tipo !== "lezione");
                      const voce = (v, n) => <Voce key={`${n}-${v.materia}-${v.testo}`} v={v} k={k} colorOf={colorOf} dove={dove} onToggle={toggleVoce} t={t} onApri={(g, x) => setAperta({ k: g, v: x })} modificabile={modificabile} onTastiera={spostaDaTastiera} />;
                      // calendario a mano: sopra la barra la mattina, sotto il pomeriggio (come sul foglio)
                      if (!piano.aMano) return voci.map(voce);
                      const mattina = voci.filter((v) => v.fascia !== "pomeriggio");
                      const pomeriggio = voci.filter((v) => v.fascia === "pomeriggio");
                      return (
                        <>
                          <div className={`ps-meta ps-mattina${t.classe(`g|${k}|mattina`)}`} {...t.zona(`g|${k}|mattina`, { tipo: "giorno", k, fascia: "mattina" })}>{mattina.map(voce)}</div>
                          <hr className="ps-bar" aria-label="Metà giornata: sopra la mattina, sotto il pomeriggio" />
                          <div className={`ps-meta ps-pomeriggio${t.classe(`g|${k}|pomeriggio`)}`} {...t.zona(`g|${k}|pomeriggio`, { tipo: "giorno", k, fascia: "pomeriggio" })}>{pomeriggio.map(voce)}</div>
                          <Tracce lista={planVisto?.tracce?.[k]} />
                        </>
                      );
                    })()}
                  </div>
                ))}
              </div>
              </div>
              );
            })}
          </div>
          )}
          <p className="sr-only" aria-live="polite">{annuncio}</p>
          {ultimo && ops.length === 0 && (
            <div className="dz-bozza dz-salvato" role="status">
              <span>Salvato ({ultimo.quante} {ultimo.quante === 1 ? "modifica" : "modifiche"}).</span>
              <div className="dz-bozza-azioni"><button type="button" onClick={annullaSalvataggio}>Annulla il salvataggio</button><button type="button" onClick={() => setUltimo(null)}>ok</button></div>
            </div>
          )}
          {(ops.length > 0 || erroreBozza) && (
            <div className="dz-bozza" role="region" aria-label="Modifiche non salvate">
              {erroreBozza && <p className="dz-bozza-errore" role="alert">{erroreBozza}</p>}
              {ops.length > 0 && (
                <>
                  <b>Modifiche non salvate ({ops.length}){ripresa ? " — riprese dalla volta scorsa" : ""}</b>
                  <ul>{ops.map((o, i) => <li key={i}>{descriviOperazione(o)}</li>)}</ul>
                </>
              )}
              <div className="dz-bozza-azioni">
                {ops.length > 0 ? (
                  <>
                    <button type="button" onClick={() => { setOps([]); setErroreBozza(""); setRipresa(false); }} disabled={salvando}>Scarta bozza</button>
                    {ops.length > 1 && <button type="button" onClick={() => setOps((o) => o.slice(0, -1))} disabled={salvando}>Annulla l&apos;ultima</button>}
                    <button type="button" className="primario" onClick={() => { setErroreBozza(""); salvaBozza(); }} disabled={salvando}>{salvando ? "Salvo…" : "Salva"}</button>
                  </>
                ) : <button type="button" onClick={() => setErroreBozza("")}>ok</button>}
              </div>
            </div>
          )}
          {t.trascinato && t.trascinato.tipo !== "giorno" && createPortal(<div className={`dz-cestino${t.classe("cestino")}`} {...t.zona("cestino", { tipo: "cestino" })}>🗑 Lascia qui per togliere</div>, document.body)}
          {anteprima && createPortal(
            <div className="dz-anteprima" aria-hidden="true">
              {anteprima.cambi.length === 0 ? "Le altre voci restano dove sono." : (
                <>
                  <b>Se lasci qui, si spostano anche:</b>
                  <ul>{anteprima.cambi.slice(0, 4).map((c) => <li key={c.id}>{c.id.replace("|", " ")}: {giornoCorto(c.da)} → {giornoCorto(c.a)}</li>)}</ul>
                  {anteprima.cambi.length > 4 && <span>e altre {anteprima.cambi.length - 4}</span>}
                </>
              )}
            </div>, document.body)}
          {nuovaIn && <NuovaVoce giorno={nuovaIn} materie={plan.materie.map((m) => m.nome)} aggiungi={aggiungi} onChiudi={() => setNuovaIn(null)} />}
          {spostaDa && <SpostaGiorno giorno={spostaDa} voci={(piano.giorni[spostaDa] || []).filter((v) => v.tipo === "manuale" && v.stato === "da fare")} ctx={ctx} aggiungi={aggiungi} onChiudi={() => setSpostaDa(null)} />}
          {aperta && <SchedaVoce key={`${aperta.k}|${aperta.v.materia}|${aperta.v.testo}`} voce={aperta.v} giorno={aperta.k} ctx={ctx} aggiungi={aggiungi} onChiudi={() => setAperta(null)} />}
          {/* la legenda: una riga, il resto si apre a tocco (prima era un paragrafo di quattro righe sempre aperto) */}
          {tel && <Avanzamento piano={piano} esami={esami} oggi={oggi} colorOf={colorOf} filtro={filtroValido} onFiltro={setFiltro} ritardi={Object.fromEntries(piano.indietro.map((x) => [x.materia, x.unita]))} />}
          <details className="ps-legenda">
            <summary>Come funziona il calendario · <span>mostra</span></summary>
            <p>{piano.aMano ? "Ogni giorno mostra quello che hai scritto: sopra la barra la mattina, sotto il pomeriggio. Tocca una voce per segnarla fatta; trascinala su un altro giorno o nel cestino; la matita ✎ apre le altre modifiche, il + aggiunge una voce. Se salti qualcosa, scivola sul prossimo posto della sua materia (i giorni liberi restano liberi; se manca posto si tolgono prima i ripassi), fino al giorno dell'esame. Tocca la data per rendere libero un giorno, trascinala su un altro giorno per scambiarli." : `Studio nuovo fino al ${shortDate(piano.fineStudio)}; da lì ripassi, simulazioni e temi completi. Tocca un passo per segnarlo fatto: se resti indietro, il resto si ridistribuisce da oggi.`}</p>
          </details>
        </>
      )}
    </div>
  );
}
