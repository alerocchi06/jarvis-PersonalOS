"use client";

import { useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch, clearFetchCache } from "@/lib/fetchCache";
import {
  EVENTI,
  CONDIZIONI,
  AZIONI,
  BOT_AUTOMAZIONI,
  FASCE_PROGRAMMA,
  RICETTE_AUTOMAZIONI,
  MAX_REGOLE,
  validaRegola,
} from "@/lib/automazioni";
import { IconBolt } from "./icons";
import { APP } from "@/lib/app";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { unisciElenco } from "@/lib/unisciElenco";
import { useDueTocchi } from "@/lib/dueTocchi";

// Motore di Automazioni AI ("se… allora…"): crea regole scrivendole in italiano normale con AI,
// attiva ricette pronte con un tocco oppure configurale/modificale a mano (spese, email, calendario,
// sonno, peso, orari fissi → task, note, WhatsApp, calendario o bot del Mac).
const VUOTA = { nome: "", quando: "spesa", seTipo: "qualsiasi", seValore: "", azione: "avvisa_whatsapp", bot: "Clover", testo: "" };

function etichettaValore(se) {
  if (!se || se.tipo === "qualsiasi") return "";
  if (se.tipo === "fascia") {
    const f = FASCE_PROGRAMMA.find(([k]) => k === se.valore);
    return f ? f[1] : String(se.valore || "");
  }
  return `«${se.valore}»`;
}

function frase(r) {
  const ev = EVENTI[r.quando]?.etichetta || r.quando;
  const condDef = CONDIZIONI[r.se?.tipo];
  const cond = !r.se || r.se.tipo === "qualsiasi" || !condDef ? "" : `, ${condDef.etichetta} ${etichettaValore(r.se)}`;
  const azDef = AZIONI[r.allora?.azione];
  const chiBot = r.allora?.azione === "chiedi_bot_mac" && r.allora?.bot ? ` (${r.allora.bot})` : "";
  const az = `${(azDef?.etichetta || r.allora?.azione || "").toLowerCase()}${chiBot}`;
  return `Quando ${ev.toLowerCase()}${cond}: ${az} → «${r.allora?.testo || ""}»`;
}

export default function CardAutomazioni({ active }) {
  const haBotMac = APP.id === "jarvis";
  const [regole, setRegole] = useState(null);
  const [aperto, setAperto] = useState(false);
  const [editId, setEditId] = useState(null);
  const [f, setF] = useState(VUOTA);
  const [fraseAi, setFraseAi] = useState("");
  const [aiStato, setAiStato] = useState({ carica: false, bozza: null, nota: null, errore: null });
  const [provaEsito, setProvaEsito] = useState({}); // { [id]: { ok, testo } }
  const [stato, setStato] = useState({ salvo: false, errore: null });
  const dueTocchi = useDueTocchi();

  useAutoRefresh(() => {
    cachedFetch("/api/profile").then((d) => setRegole(d.profile?.automationRules || [])).catch(() => {});
  }, 10 * 60 * 1000, active);

  async function salvaElenco(prossimo) {
    setStato({ salvo: true, errore: null });
    try {
      const prima = regole || [];
      setRegole(await salvaCampoProfilo("automationRules", (fresche) => unisciElenco(prima, prossimo, Array.isArray(fresche) ? fresche : [])));
      clearFetchCache();
      setStato({ salvo: false, errore: null });
      return true;
    } catch (e) {
      setStato({ salvo: false, errore: e.message || "Salvataggio non riuscito." });
      return false;
    }
  }

  async function aggiungiRegolaPronta(regola) {
    if ((regole || []).length >= MAX_REGOLE) {
      setStato({ salvo: false, errore: `Al massimo ${MAX_REGOLE} regole.` });
      return false;
    }
    const v = validaRegola({ ...regola, id: regola.id || crypto.randomUUID(), attiva: true });
    if (!v.ok) {
      setStato({ salvo: false, errore: v.errore });
      return false;
    }
    return salvaElenco([...(regole || []), v.regola]);
  }

  async function creaConAi(ev) {
    ev.preventDefault();
    const q = fraseAi.trim();
    if (!q || aiStato.carica) return;
    setAiStato({ carica: true, bozza: null, nota: null, errore: null });
    try {
      const res = await fetch("/api/automazioni/crea", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frase: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.regola) throw new Error(data?.error || "Non sono riuscito a creare la regola.");
      setAiStato({ carica: false, bozza: data.regola, nota: data.nota || null, errore: null });
    } catch (err) {
      setAiStato({ carica: false, bozza: null, nota: null, errore: err?.message || "Errore nella creazione." });
    }
  }

  async function confermaBozzaAi() {
    if (!aiStato.bozza) return;
    if (await aggiungiRegolaPronta(aiStato.bozza)) {
      setFraseAi("");
      setAiStato({ carica: false, bozza: null, nota: null, errore: null });
    }
  }

  async function provaRegola(r) {
    setProvaEsito((p) => ({ ...p, [r.id]: { ok: null, testo: "Provo…" } }));
    try {
      const res = await fetch("/api/automazioni/prova", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regola: r }),
      });
      const data = await res.json().catch(() => ({}));
      setProvaEsito((p) => ({
        ...p,
        [r.id]: res.ok
          ? { ok: true, testo: data.esito || "Eseguita!" }
          : { ok: false, testo: data.error || "Non eseguita." },
      }));
    } catch {
      setProvaEsito((p) => ({ ...p, [r.id]: { ok: false, testo: "Errore di rete." } }));
    }
  }

  function apriModifica(r) {
    setEditId(r.id);
    setF({
      nome: r.nome || "",
      quando: r.quando || "spesa",
      seTipo: r.se?.tipo || (r.quando === "programma" ? "fascia" : "qualsiasi"),
      seValore: r.se?.valore ?? "",
      azione: r.allora?.azione || "avvisa_whatsapp",
      bot: r.allora?.bot || "Clover",
      testo: r.allora?.testo || "",
    });
    setAperto(true);
    setStato({ salvo: false, errore: null });
  }

  function chiudiModulo() {
    setAperto(false);
    setEditId(null);
    setF(VUOTA);
    setStato({ salvo: false, errore: null });
  }

  async function salvaModulo(ev) {
    ev.preventDefault();
    const allora = f.azione === "chiedi_bot_mac"
      ? { azione: f.azione, bot: f.bot, testo: f.testo }
      : { azione: f.azione, testo: f.testo };
    if (editId) {
      const esistente = (regole || []).find((x) => x.id === editId);
      const v = validaRegola({ id: editId, nome: f.nome, quando: f.quando, se: { tipo: f.seTipo, valore: f.seValore }, allora, attiva: esistente ? esistente.attiva !== false : true });
      if (!v.ok) {
        setStato({ salvo: false, errore: v.errore });
        return;
      }
      if (await salvaElenco((regole || []).map((x) => (x.id === editId ? v.regola : x)))) chiudiModulo();
      return;
    }
    if (await aggiungiRegolaPronta({ id: crypto.randomUUID(), nome: f.nome, quando: f.quando, se: { tipo: f.seTipo, valore: f.seValore }, allora, attiva: true })) {
      chiudiModulo();
    }
  }

  const condizioniEvento = f.quando === "programma" ? EVENTI[f.quando].condizioni : ["qualsiasi", ...EVENTI[f.quando].condizioni];
  const cond = CONDIZIONI[f.seTipo] || CONDIZIONI.qualsiasi;
  const nomiAttivi = new Set((regole || []).map((r) => String(r.nome || "").toLowerCase()));
  const ricetteVisibili = haBotMac ? RICETTE_AUTOMAZIONI : RICETTE_AUTOMAZIONI.filter((ric) => ric.allora?.azione !== "chiedi_bot_mac");
  const azioniVisibili = Object.entries(AZIONI).filter(([k]) => haBotMac || k !== "chiedi_bot_mac");

  return (
    <div className="card c12 automazioni-regole" id="card-automazioni-regole">
      <div className="card-head">
        <h3 className="card-title"><IconBolt className="settings-title-icon" aria-hidden="true" />Pilota automatico &amp; Regole AI</h3>
        <button
          type="button"
          className="refresh-btn"
          onClick={() => (aperto ? chiudiModulo() : setAperto(true))}
          aria-expanded={aperto}
        >
          {aperto ? "Chiudi modulo" : "+ Manuale"}
        </button>
      </div>
      <div className="settings-note">
        <span className="settings-note-body">
          Collega {APP.nome}, Gmail, Calendario{haBotMac ? ", WhatsApp e i tuoi bot sul Mac" : " e Notifiche"}: scrivi una regola in italiano e {APP.nome} la mette in azione da solo.
        </span>
      </div>

      <form className="aut-ai-bar" onSubmit={creaConAi}>
        <input
          type="text"
          value={fraseAi}
          maxLength={300}
          placeholder={haBotMac ? "Scrivi in italiano… es. «Ogni domenica sera chiedi a Clover di prepararmi la settimana»" : "Scrivi in italiano… es. «Quando spendo più di 50 euro avvisami»"}
          onChange={(e) => setFraseAi(e.target.value)}
          disabled={aiStato.carica || stato.salvo}
        />
        <button type="submit" className="aut-primario" disabled={aiStato.carica || stato.salvo || !fraseAi.trim()}>
          {aiStato.carica ? "Preparo…" : "✨ Crea"}
        </button>
      </form>
      {aiStato.errore && <span className="aut-errore">{aiStato.errore}</span>}
      {aiStato.bozza && (
        <div className="aut-bozza" role="status">
          <div>
            <b>✨ {aiStato.bozza.nome}</b>
            <span>{frase(aiStato.bozza)}</span>
            {aiStato.nota && <small className="aut-prova-esito">{aiStato.nota}</small>}
          </div>
          <div className="aut-azioni">
            <button type="button" className="aut-primario" onClick={confermaBozzaAi} disabled={stato.salvo}>Salva regola</button>
            <button type="button" onClick={() => setAiStato({ carica: false, bozza: null, nota: null, errore: null })}>Annulla</button>
          </div>
        </div>
      )}

      {regole && (
        <div className="aut-ricette" aria-label="Ricette pronte">
          <span className="aut-ricette-et">Ricette pronte (1 tocco):</span>
          <div className="aut-ricette-lista">
            {ricetteVisibili.map((ric) => {
              const gia = nomiAttivi.has(ric.nome.toLowerCase());
              return (
                <button
                  key={ric.nome}
                  type="button"
                  className={`aut-ricetta${gia ? " gia" : ""}`}
                  disabled={gia || stato.salvo}
                  onClick={() => aggiungiRegolaPronta({ ...ric, id: crypto.randomUUID() })}
                >
                  {gia ? "✓ " : "+ "}{ric.nome}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {regole && regole.length === 0 && !aperto && (
        <span className="dim aut-nota">Nessuna regola attiva ancora: scrivila qui sopra in italiano oppure tocca una ricetta pronta.</span>
      )}
      {regole && regole.length > 0 && (
        <ul className="aut-lista">
          {regole.map((r) => (
            <li key={r.id} className={r.attiva === false ? "spenta" : ""}>
              <div>
                <b>{r.nome}</b>
                <span>{frase(r)}</span>
                {provaEsito[r.id] && (
                  <small className={`aut-prova-esito${provaEsito[r.id].ok === false ? " err" : provaEsito[r.id].ok ? " ok" : ""}`}>
                    {provaEsito[r.id].testo}
                  </small>
                )}
              </div>
              <div className="aut-azioni">
                <button type="button" onClick={() => provaRegola(r)} disabled={stato.salvo} title="Esegui subito una prova">▶ Prova</button>
                <button type="button" onClick={() => apriModifica(r)} disabled={stato.salvo}>Modifica</button>
                <button type="button" onClick={() => salvaElenco(regole.map((x) => (x.id === r.id ? { ...x, attiva: x.attiva === false } : x)))} disabled={stato.salvo}>{r.attiva === false ? "Accendi" : "Spegni"}</button>
                <button
                  type="button"
                  className={dueTocchi.armato === r.id ? "in-conferma" : ""}
                  onClick={() => { if (dueTocchi.chiedi(r.id)) salvaElenco(regole.filter((x) => x.id !== r.id)); }}
                  disabled={stato.salvo}
                  aria-label={dueTocchi.armato === r.id ? `Conferma eliminazione di ${r.nome}` : `Elimina la regola ${r.nome}`}
                >
                  {dueTocchi.armato === r.id ? "Conferma?" : "Elimina"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {aperto && (
        <form className="aut-form" onSubmit={salvaModulo}>
          <label><span>Come la chiami</span><input type="text" value={f.nome} maxLength={60} placeholder="es. Spesa grossa" onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
          <label><span>Quando</span>
            <select
              value={f.quando}
              onChange={(e) => {
                const q = e.target.value;
                setF({
                  ...f,
                  quando: q,
                  seTipo: q === "programma" ? "fascia" : "qualsiasi",
                  seValore: q === "programma" ? "domenica_sera" : "",
                });
              }}
            >
              {Object.entries(EVENTI).map(([k, v]) => <option key={k} value={k}>{v.etichetta}</option>)}
            </select>
          </label>
          <label><span>E solo se</span>
            <select value={f.seTipo} onChange={(e) => setF({ ...f, seTipo: e.target.value, seValore: e.target.value === "fascia" ? "domenica_sera" : "" })}>
              {condizioniEvento.map((k) => <option key={k} value={k}>{CONDIZIONI[k].etichetta}</option>)}
            </select>
          </label>
          {cond.conValore && (
            <label>
              <span>Valore</span>
              {cond.scelte ? (
                <select value={f.seValore} onChange={(e) => setF({ ...f, seValore: e.target.value })}>
                  {cond.scelte.map(([k, lab]) => <option key={k} value={k}>{lab}</option>)}
                </select>
              ) : (
                <input type="text" inputMode={cond.numerico ? "decimal" : "text"} value={f.seValore} maxLength={60} onChange={(e) => setF({ ...f, seValore: e.target.value })} />
              )}
            </label>
          )}
          <label><span>Allora</span>
            <select value={f.azione} onChange={(e) => setF({ ...f, azione: e.target.value })}>
              {azioniVisibili.map(([k, v]) => <option key={k} value={k}>{v.etichetta}</option>)}
            </select>
          </label>
          {AZIONI[f.azione]?.conBot && haBotMac && (
            <label><span>Quale bot sul Mac</span>
              <select value={f.bot} onChange={(e) => setF({ ...f, bot: e.target.value })}>
                {BOT_AUTOMAZIONI.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
          )}
          <label className="aut-largo">
            <span>Cosa scrivere o chiedere (puoi usare {"{testo}"}, {"{importo}"}, {"{mittente}"}, {"{valore}"})</span>
            <input type="text" value={f.testo} maxLength={260} placeholder="es. Controlla il budget dopo {testo} ({importo})" onChange={(e) => setF({ ...f, testo: e.target.value })} />
          </label>
          <div className="aut-azioni">
            <button type="submit" className="aut-primario" disabled={stato.salvo}>{stato.salvo ? "…" : editId ? "Salva modifiche" : "Salva la regola"}</button>
            {editId && <button type="button" onClick={chiudiModulo} disabled={stato.salvo}>Annulla</button>}
          </div>
        </form>
      )}
      {stato.errore && <span className="aut-errore">{stato.errore}</span>}
    </div>
  );
}
