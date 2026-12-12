"use client";

import { unoAlGiorno } from "@/lib/unoAlGiorno";
import { useCallback, useState } from "react";
import AreaChart from "../AreaChart";
import CardObiettivi from "../CardObiettivi";
import { Ciambella } from "../Grafici";
import { cachedFetch } from "@/lib/fetchCache";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { groupByCategory } from "@/lib/expenseCategories";
import { fetteCiambella } from "@/lib/grafici";

// Soldi sul computer, rifatto da capo (6 dic 2026): una pagina a riquadri — le spese del mese in grande, dove sono andate, il patrimonio
// nel tempo, i conti con le persone, le ultime spese e gli obiettivi. Stessi dati delle schede (stessa cache), nessun modello.
// con i centesimi sempre a due cifre quando ci sono ("€ 42,30", non "€ 42,3")
const eur = (v, d = 0) => `€ ${Number(v).toLocaleString("it-IT", { minimumFractionDigits: d && !Number.isInteger(Number(v)) ? d : 0, maximumFractionDigits: d })}`;
const senzaEmoji = (s) => String(s).replace(/^[^\p{L}\p{N}]+/u, "");
const scrivi = (testo) => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: testo } }));

export default function RiepilogoSoldi({ active, vai }) {
  const [d, setD] = useState(null);
  const carica = useCallback(async () => {
    const leggi = (url) => cachedFetch(url).catch(() => null);
    const [fin, spese, debiti, profilo] = await Promise.all([leggi("/api/finance"), leggi("/api/expenses"), leggi("/api/debts"), leggi("/api/profile")]);
    // una lettura fallita (null) non deve cancellare quello che si vedeva: "ti devono € 35" diventava "In pari"
    setD((p) => ({ fin: fin ?? p?.fin ?? null, spese: spese ?? p?.spese ?? null, debiti: Array.isArray(debiti) ? debiti : p?.debiti || [], budgets: profilo ? profilo.profile?.expenseBudgets || {} : p?.budgets || {}, regole: profilo ? profilo.profile?.expenseRules || [] : p?.regole || [] }));
  }, []);
  useAutoRefresh(carica, 90000, active);

  if (!d) return <div className="pcg" aria-busy="true">{[5, 7, 8, 4].map((n, i) => <div key={i} className={`pct pct-${n} pct-attesa`} />)}</div>;

  const mese = new Date().toLocaleDateString("it-IT", { month: "long" });
  const t = d.spese?.totals || null;
  const inizio = new Date(); inizio.setDate(1); inizio.setHours(0, 0, 0, 0);
  const tutte = d.spese?.expenses || [];
  const categorie = groupByCategory(tutte.filter((e) => new Date(e.createdAt) >= inizio), d.regole);
  const ultime = [...tutte].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 7);
  const tetto = Object.values(d.budgets || {}).reduce((a, v) => a + (Number(v) > 0 ? Number(v) : 0), 0);
  const diff = t && t.lastMonthToDate > 0 ? Math.round(t.month - t.lastMonthToDate) : null;
  const latest = d.fin?.latest || null;
  const punti = (d.fin?.snapshots || []).map((s) => ({ date: s.extractedAt, value: s.netWorth }));
  const persone = d.debiti.filter((x) => x.saldo !== 0).sort((a, b) => Math.abs(b.saldo) - Math.abs(a.saldo));
  const saldo = persone.reduce((s, x) => s + x.saldo, 0);

  return (
    <div className="pcg">
      <section className="pct pct-5 pct-pieno privacy-sensitive" aria-label={`Spese di ${mese}`}>
        <h2 className="pct-titolo">Spese di {mese}</h2>
        <p className="pct-enorme">{t ? eur(t.month) : "—"}</p>
        {tetto > 0 && t && <span className="pct-barra"><i style={{ width: `${Math.min(100, (t.month / tetto) * 100)}%` }} /></span>}
        <p className="pct-nota">{tetto > 0 && t ? `${t.month > tetto ? `${eur(t.month - tetto)} oltre` : `Restano ${eur(tetto - t.month)}`} su ${eur(tetto)}` : diff == null ? (t ? `Oggi ${eur(t.today)} · ultimi 7 giorni ${eur(t.week)}` : "Nessuna spesa registrata") : diff === 0 ? "Come il mese scorso a questa data" : `${eur(Math.abs(diff))} ${diff > 0 ? "più" : "meno"} del mese scorso a questa data`}</p>
        <div className="pct-azioni">
          <button type="button" className="pct-primario" onClick={() => scrivi("Ho speso ")}>Segna una spesa</button>
          <button type="button" onClick={() => vai("spese")}>Tutte le spese</button>
        </div>
      </section>

      <section className="pct pct-7" aria-label="Dove sono andati">
        <h2 className="pct-titolo">Dove sono andati</h2>
        {categorie.length
          ? <Ciambella titolo="Spese del mese per categoria" fette={fetteCiambella(categorie).map((f) => ({ ...f, nome: senzaEmoji(f.nome) }))} formato={(v) => eur(v)} centro={t ? eur(t.month) : ""} sotto={mese} />
          : <div className="pct-vuoto"><p>Quando segni una spesa, qui vedi per cosa.</p></div>}
      </section>

      <section className="pct pct-8" aria-label="Patrimonio">
        <button type="button" className="pct-testa" onClick={() => vai("patrimonio")}><h2 className="pct-titolo">Patrimonio</h2><span>Voci e storico ›</span></button>
        <p className="pct-grande privacy-sensitive">{latest ? eur(latest.netWorth) : "—"}</p>
        {punti.length >= 2
          ? <div className="privacy-sensitive"><AreaChart points={unoAlGiorno(punti)} format={(v) => eur(v)} fill timeScale estremi /></div>
          : <div className="pct-vuoto"><p>{latest ? "Alla prossima istantanea compare il grafico." : "Scrivi dove tieni i soldi per vedere il totale nel tempo."}</p><button type="button" onClick={() => vai("patrimonio")}>{latest ? "Aggiorna le voci" : "Aggiungi le voci"}</button></div>}
      </section>

      <section className="pct pct-4 privacy-sensitive" aria-label="Con le persone">
        <h2 className="pct-titolo">Con le persone</h2>
        <p className="pct-grande">{saldo === 0 ? "In pari" : eur(Math.abs(saldo))} <small>{saldo > 0 ? "ti devono" : saldo < 0 ? "devi" : ""}</small></p>
        {persone.length ? (
          <ul className="pct-righe">
            {persone.slice(0, 6).map((p) => <li key={p.id}><span>{p.persona}</span><b className={p.saldo < 0 ? "red" : "green"}>{p.saldo < 0 ? "−" : "+"} {eur(Math.abs(p.saldo))}</b></li>)}
          </ul>
        ) : <div className="pct-vuoto"><p>Nessun conto aperto.</p></div>}
      </section>

      <section className="pct pct-6" aria-label="Ultime spese">
        <button type="button" className="pct-testa" onClick={() => vai("spese")}><h2 className="pct-titolo">Ultime spese</h2><span>›</span></button>
        {ultime.length ? (
          <ul className="pct-righe">
            {ultime.map((e) => <li key={e.id}><span>{e.description || e.name || e.category || "Spesa"}<small>{new Date(e.createdAt).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</small></span><b className="privacy-sensitive">{e.amount == null ? "—" : eur(e.amount, 2)}</b></li>)}
          </ul>
        ) : <div className="pct-vuoto"><p>Nessuna spesa ancora.</p></div>}
      </section>

      <div className="pct-6 pct-scheda"><CardObiettivi active={active} /></div>
    </div>
  );
}
