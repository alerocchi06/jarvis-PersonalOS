"use client";

import { useMemo, useState } from "react";
import { pianoStudio, studioDelGiorno, frasiPerTask, fattiDopoToggle, esamiPerMateria } from "@/lib/pianoStudio";
import { getTodayKey } from "@/lib/date";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { useTelefono } from "@/lib/useTelefono";

// Il piano di studio come un calendario a mano: per ogni giorno cosa studiare di ogni
// materia (File di Fisica, pagine di Analisi, settimane di Algebra...), con ripassi,
// simulazioni e il tema d'esame completo negli ultimi giorni. Lo calcola lib/pianoStudio.js
// (nessuna AI, nessuna rete). Le impostazioni stanno in university.studyPlan (lo stesso
// jsonb del profilo: nessuna migrazione).
const DAY_SHORT = ["L", "M", "M", "G", "V", "S", "D"];
const DAY_NAMES = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const todayKey = () => getTodayKey();
const wd = (key) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;
const shortDate = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

const EMPTY = { da: "", a: "", giorniRipasso: 10, materie: [] };

// Sul telefono il piano è una settimana per volta, come il calendario della Home: sette giorni con dei pallini (uno per passo, spenti quelli
// fatti), le frecce per passare da una settimana all'altra, e sotto i passi del giorno toccato da spuntare.
const giornoPiu = (key, n) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const lunedi = (key) => giornoPiu(key, -wd(key));

function CalendarioSettimana({ piano, oggi, colorOf, toggleVoce, toggleLibero }) {
  const chiavi = Object.keys(piano.giorni).sort();
  const primaSett = lunedi(chiavi[0] || oggi), ultimaSett = lunedi(chiavi[chiavi.length - 1] || oggi);
  const inizio = oggi < primaSett ? primaSett : oggi > giornoPiu(ultimaSett, 6) ? ultimaSett : lunedi(oggi);
  const [sett, setSett] = useState(inizio);
  const [sel, setSel] = useState(oggi >= sett && oggi <= giornoPiu(sett, 6) ? oggi : sett);
  const giorni = Array.from({ length: 7 }, (_, i) => giornoPiu(sett, i));
  const vai = (n) => { const nuova = giornoPiu(sett, 7 * n); setSett(nuova); setSel(oggi >= nuova && oggi <= giornoPiu(nuova, 6) ? oggi : nuova); };
  const torna = () => { setSett(lunedi(oggi)); setSel(oggi); };
  const voci = (k) => ((piano.giorni[k] || []).filter((v) => v.tipo !== "lezione"));
  const voceSel = voci(sel);
  const libero = piano.liberi.includes(sel);
  const titolo = `${shortDate(giorni[0])} – ${shortDate(giorni[6])}`;
  return (
    <div className="ps-mese">
      <div className="ps-mese-testa">
        <b>{titolo}</b>
        <span className="ps-mese-nav">
          <button type="button" onClick={() => vai(-1)} disabled={sett <= primaSett} aria-label="Settimana prima">‹</button>
          <button type="button" className="ps-mese-oggi" onClick={torna} disabled={sett === lunedi(oggi)}>oggi</button>
          <button type="button" onClick={() => vai(1)} disabled={sett >= ultimaSett} aria-label="Settimana dopo">›</button>
        </span>
      </div>
      <div className="ps-sett-giorni" role="tablist" aria-label="Giorni della settimana">
        {giorni.map((k) => {
          const vs = voci(k);
          const esame = (piano.esami[k] || []).length > 0;
          return (
            <button type="button" key={k} role="tab" aria-selected={k === sel} className={`ps-sg${k === oggi ? " oggi" : ""}${k === sel ? " sel" : ""}${!piano.giorni[k] ? " fuori" : ""}${piano.liberi.includes(k) ? " libero" : ""}`} aria-label={`${DAY_NAMES[wd(k)]} ${Number(k.slice(8))}: ${vs.length} passi${esame ? ", esame" : ""}`} onClick={() => setSel(k)}>
              <span className="ps-sg-g">{DAY_NAMES[wd(k)].toUpperCase()}</span>
              <span className="ps-sg-n">{Number(k.slice(8))}</span>
              <span className="ps-mc-p">{esame ? <i className="esame" /> : null}{vs.slice(0, 4).map((v, j) => <i key={j} className={v.stato === "fatto" ? "fatto" : ""} style={{ background: `var(${colorOf(v.materia)})` }} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="ps-mese-giorno">
        <div className="ps-mese-gtesta">
          <b>{new Date(`${sel}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</b>
          {piano.giorni[sel] && <button type="button" className="ps-ghost" onClick={() => toggleLibero(sel)}>{libero ? "Rimetti normale" : "Giorno libero"}</button>}
        </div>
        {(piano.esami[sel] || []).map((e) => <span key={e} className="ps-esame" style={{ "--bar-color": `var(${colorOf(e)})` }}>Esame {e}</span>)}
        {voceSel.length === 0 && <p className="dim">{libero ? "Giorno libero." : piano.giorni[sel] ? "Niente da studiare." : "Fuori dal piano."}</p>}
        {voceSel.map((v, n) => (
          <button type="button" key={n} className={`ps-item ${v.tipo} ${v.stato}`} style={{ "--bar-color": `var(${colorOf(v.materia)})` }} aria-pressed={v.stato === "fatto"} onClick={() => toggleVoce(sel, v)}>
            <span className="ps-check" aria-hidden="true">{v.stato === "fatto" ? "✓" : ""}</span><b>{v.materia}</b> {v.testo}{v.nota ? ` · ${v.nota}` : ""}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function PianoStudioCard({ university, persist, subjects, colorOf }) {
  const saved = university.studyPlan || null;
  const lastExam = (university.exams || []).map((e) => e.date).filter(Boolean).sort().at(-1) || "";
  const tel = useTelefono();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState("");
  const [aperte, setAperte] = useState([]); // settimane lontane aperte a mano (indice)
  const plan = saved && saved.da && saved.a && saved.materie?.length ? saved : null;

  const oggi = todayKey();
  // il piano arriva fino al giorno dell'esame (anche oltre "al"): gli esami li prende dall'università, o dal giorno scritto sulla materia
  const piano = useMemo(() => (plan ? pianoStudio({ da: plan.da, a: plan.a, materie: plan.materie, giorniRipasso: plan.giorniRipasso, fatti: plan.fatti || null, oggi, manuali: plan.manuali || null, esami: esamiPerMateria(plan.materie, university.exams, oggi), liberi: plan.liberi || null }) : null), [plan, oggi, university.exams]);

  // un tocco sulla data rende il giorno libero (o lo rimette normale): le voci di quel giorno passano al prossimo posto delle loro materie
  function toggleLibero(k) {
    const liberi = plan.liberi || [];
    persist({ ...university, studyPlan: { ...plan, liberi: liberi.includes(k) ? liberi.filter((x) => x !== k) : [...liberi, k].sort() } });
  }

  // un tocco su un passo lo segna fatto (o lo toglie): le unità fatte si salvano come intervalli
  function toggleVoce(k, v) {
    persist({ ...university, studyPlan: { ...plan, fatti: fattiDopoToggle(plan.fatti, k, v) } });
  }

  function startEdit() {
    setDraft(saved ? { ...EMPTY, ...saved, materie: saved.materie.map((m) => ({ ...m })) } : { ...EMPTY, da: oggi, a: lastExam || "", materie: subjects.slice(0, 3).map((nome) => ({ id: crypto.randomUUID(), nome, unita: 10, etichetta: "Lezione", giorni: [0, 1, 2, 3, 4], nota: "" })) });
    setEditing(true);
  }
  function setMateria(id, patch) { setDraft((d) => ({ ...d, materie: d.materie.map((m) => (m.id === id ? { ...m, ...patch } : m)) })); }
  function toggleGiorno(id, g) {
    setDraft((d) => ({ ...d, materie: d.materie.map((m) => (m.id !== id ? m : { ...m, giorni: m.giorni.includes(g) ? m.giorni.filter((x) => x !== g) : [...m.giorni, g].sort() })) }));
  }
  function save() {
    const materie = draft.materie.filter((m) => m.nome.trim() && Number(m.unita) > 0).map((m) => ({ ...m, nome: m.nome.trim(), unita: Math.floor(Number(m.unita)), etichetta: (m.etichetta || "Unità").trim(), nota: (m.nota || "").trim() }));
    persist({ ...university, studyPlan: draft.da && draft.a && materie.length ? { da: draft.da, a: draft.a, giorniRipasso: Math.max(0, Math.floor(Number(draft.giorniRipasso) || 0)), materie, fatti: saved?.fatti || null, manuali: saved?.manuali || null, liberi: saved?.liberi || [] } : null });
    setEditing(false);
  }
  function remove() { persist({ ...university, studyPlan: null }); setEditing(false); }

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
        <button type="button" className="uni-add-btn" onClick={startEdit}>{plan ? "modifica" : "+ crea il piano"}</button>
      </div>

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
            {saved?.manuali && <button type="button" className="ps-ghost" onClick={() => { persist({ ...university, studyPlan: { ...saved, manuali: null } }); setEditing(false); }}>Torna al calcolo automatico</button>}
            {saved && <button type="button" className="ps-ghost" onClick={remove}>Elimina il piano</button>}
            <button type="button" className="ps-ghost" onClick={() => setEditing(false)}>Annulla</button>
            <button type="button" className="uni-add-btn" onClick={save}>Genera il piano</button>
          </div>
        </div>
      )}

      {plan && piano && !editing && (
        <>
          <div className="ps-today">
            <b>Oggi:</b> {oggi >= plan.da && oggi <= piano.fine ? (piano.liberi.includes(oggi) ? "giorno libero" : studioDelGiorno(piano, oggi).join(" · ") || "giorno libero dallo studio") : "fuori dal periodo del piano"}
            {oggi >= plan.da && oggi <= piano.fine && studioDelGiorno(piano, oggi).length > 0 && <button type="button" className="ps-ghost" onClick={oggiNeiTask}>Mettilo nei task</button>}
            {msg && <span className="dim"> {msg}</span>}
          </div>
          {piano.indietro.length > 0 && (
            <div className="ps-late" role="status">
              <b>Sei un po' indietro:</b> {piano.indietro.map((x) => `${x.materia} (${x.unita} ${x.unita === 1 ? "unità" : "unità"})`).join(", ")}.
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
          {tel ? <CalendarioSettimana piano={piano} oggi={oggi} colorOf={colorOf} toggleVoce={toggleVoce} toggleLibero={toggleLibero} /> : (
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
                  <button type="button" key={i} className="ps-sett-chiusa ps-freccia" aria-expanded="false" onClick={() => setAperte((a) => [...new Set([...a, prima ? fine : i])])}>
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
                  <div role="cell" key={j} className={`ps-day${k === oggi ? " today" : ""}${k && k < oggi ? " past" : ""}${!k ? " empty" : ""}${k && piano.liberi.includes(k) ? " libero" : ""}${k && !(piano.esami[k] || []).length && !piano.giorni[k].some((v) => v.tipo !== "lezione") ? " vuoto" : ""}`}>
                    {k && <button type="button" className="ps-date" aria-pressed={piano.liberi.includes(k)} title={piano.liberi.includes(k) ? "Giorno libero: tocca per rimetterlo normale" : "Tocca per rendere libero questo giorno"} onClick={() => toggleLibero(k)}>{wd(k) === 0 || k === plan.da || k.endsWith("-01") ? shortDate(k) : Number(k.slice(8))}<i className="ps-dn">{DAY_NAMES[wd(k)]}</i></button>}
                    {k && piano.liberi.includes(k) && <span className="ps-libero-tag">libero</span>}
                    {k && (piano.esami[k] || []).map((m) => <span key={m} className="ps-esame" style={{ "--bar-color": `var(${colorOf(m)})` }}>Esame {m}</span>)}
                    {k && (() => {
                      const voci = piano.giorni[k].filter((v) => v.tipo !== "lezione");
                      const voce = (v, n) => (
                        <button type="button" key={n} className={`ps-item ${v.tipo} ${v.stato}`} style={{ "--bar-color": `var(${colorOf(v.materia)})` }} aria-pressed={v.stato === "fatto"} title={v.stato === "fatto" ? "Fatto: tocca per togliere la spunta" : v.spostata ? `Spostato dal ${shortDate(v.origine)}: tocca per segnarlo fatto` : "Tocca per segnarlo fatto"} onClick={() => toggleVoce(k, v)}>
                          <span className="ps-check" aria-hidden="true">{v.stato === "fatto" ? "✓" : ""}</span><b>{v.materia}</b> {v.testo}{v.nota ? ` · ${v.nota}` : ""}
                        </button>
                      );
                      // calendario a mano: sopra la barra la mattina, sotto il pomeriggio (come sul foglio)
                      if (!piano.aMano) return voci.map(voce);
                      const mattina = voci.filter((v) => v.fascia !== "pomeriggio");
                      const pomeriggio = voci.filter((v) => v.fascia === "pomeriggio");
                      return (
                        <>
                          <div className="ps-meta ps-mattina">{mattina.map(voce)}</div>
                          <hr className="ps-bar" aria-label="Metà giornata: sopra la mattina, sotto il pomeriggio" />
                          <div className="ps-meta ps-pomeriggio">{pomeriggio.map(voce)}</div>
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
          <div className="dim" style={{ fontSize: "11.5px", marginTop: 8 }}>{piano.aMano ? "Calendario scritto a mano: ogni giorno mostra esattamente quello che hai scritto: sopra la barra la mattina, sotto il pomeriggio. Tocca un passo per segnarlo fatto: se salti qualcosa, scivola sul prossimo giorno con posto (i giorni liberi restano liberi) e, se manca posto, si tolgono prima i ripassi. Il piano arriva fino al giorno dell'esame di ogni materia. Tocca la data di un giorno per renderlo libero." : `Studio nuovo fino al ${shortDate(piano.fineStudio)}; da lì ripassi, simulazioni e temi completi. Tocca un passo per segnarlo fatto: se resti indietro, il resto si ridistribuisce da oggi.`}</div>
        </>
      )}
    </div>
  );
}
