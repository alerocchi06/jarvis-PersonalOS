"use client";

import { useCallback, useMemo, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { fraseSoldi, sommaTipo } from "@/lib/soldiFrase";
import { groupByCategory } from "@/lib/expenseCategories";
import { righeBudget, testoBudget } from "@/lib/budget";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import AreaChart from "./AreaChart";
import { unoAlGiorno } from "@/lib/unoAlGiorno";
import { IconTrendUp, IconReceipt, IconHandshake, IconDatabase } from "./icons";
import { Ciambella as CiambellaSpese } from "./Grafici";
import { fetteCiambella } from "@/lib/grafici";
import { haFunzione } from "@/lib/app";

// La cima della schermata Soldi, "da banca" (6 nov 2026, terza versione): una riga, poi i grafici protagonisti —
// l'andamento del patrimonio, la ripartizione (ciambella), le spese del mese per categoria, i conti con le persone.
// Dati già letti dalle schede (stessa cache). I numeri si sfocano con la privacy (classe "privacy-sensitive").
const eur = (v, d = 0) => `€ ${Number(v).toLocaleString("it-IT", { maximumFractionDigits: d })}`;
const con = (v) => `${v > 0 ? "+" : "−"} ${eur(Math.abs(v))}`;
const senzaEmoji = (s) => String(s).replace(/^[^\p{L}\p{N}]+/u, "");

function Ciambella({ parti }) {
  const R = 52, C = 2 * Math.PI * R;
  const tot = parti.reduce((s, p) => s + p.valore, 0);
  let acc = 0;
  return (
    <div className="ciambella">
      <svg viewBox="0 0 140 140" role="img" aria-label={parti.map((p) => `${p.nome} ${Math.round((p.valore / (tot || 1)) * 100)}%`).join(", ")}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--bg-sunken-2)" strokeWidth="16" />
        {tot > 0 && parti.map((p) => {
          const len = (p.valore / tot) * C;
          const el = <circle key={p.nome} cx="70" cy="70" r={R} fill="none" stroke={p.colore} strokeWidth="16" strokeDasharray={`${Math.max(len - 3, 0)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" strokeLinecap="round" />;
          acc += len;
          return el;
        })}
      </svg>
    </div>
  );
}

// parte (solo nuova struttura, 5 dic 2026): "radice" = una scheda con patrimonio, spese del mese e ciambella; "patrimonio" | "budget" | "persone" = la sezione di quella pagina. Senza parte: la cima di sempre.
export default function SoldiTesta({ active, parte = null, onPatrimonio = null }) {
  const [d, setD] = useState({ ok: false, fin: null, spese: null, debiti: [], budgets: {}, regole: [] });
  const carica = useCallback(async () => {
    const leggi = (url) => cachedFetch(url).catch(() => null);
    // il profilo intero (come la scheda Spese: stessa lettura in cache) perché i tetti per categoria non stanno in quello leggero
    const [fin, spese, debiti, profilo] = await Promise.all([leggi("/api/finance"), leggi("/api/expenses"), leggi("/api/debts"), leggi("/api/profile")]);
    // una lettura fallita (null) non deve cancellare quello che si vedeva (come in pc/RiepilogoSoldi.js)
    setD((p) => ({ ok: true, fin: fin ?? p.fin, spese: spese ?? p.spese, debiti: Array.isArray(debiti) ? debiti : p.debiti, budgets: profilo ? profilo.profile?.expenseBudgets || {} : p.budgets, regole: profilo ? profilo.profile?.expenseRules || [] : p.regole }));
  }, []);
  useAutoRefresh(carica, 90000, active);

  const latest = d.fin?.latest || null;
  const prec = d.fin?.previous || null;
  const delta = latest && prec ? Math.round(latest.netWorth - prec.netWorth) : null;
  const punti = unoAlGiorno((d.fin?.snapshots || []).map((s) => ({ date: s.extractedAt, value: s.netWorth })));
  const liq = latest ? sommaTipo(latest.categories, "liquidita") : 0;
  const inv = latest ? sommaTipo(latest.categories, "investito") : 0;
  const senzaRip = liq + inv > 0 && (liq === 0 || inv === 0);
  const pl = liq + inv > 0 ? Math.round((liq / (liq + inv)) * 100) : 0;
  const t = d.spese?.totals || null;
  const vsMese = t && t.lastMonthToDate > 0 ? Math.round(t.month - t.lastMonthToDate) : null;
  const categorieMese = useMemo(() => {
    const mese = new Date(); mese.setDate(1); mese.setHours(0, 0, 0, 0);
    return groupByCategory((d.spese?.expenses || []).filter((e) => new Date(e.createdAt) >= mese), d.regole);
  }, [d.spese, d.regole]);
  // le categorie con un tetto (barra piena = tetto) e, sotto, le altre più care (barra relativa alla più cara)
  const { conBudget, senza } = useMemo(() => righeBudget(categorieMese, d.budgets), [categorieMese, d.budgets]);
  const categorie = senza.slice(0, Math.max(3, 6 - conBudget.length));
  const massimo = categorie[0]?.total || 1;
  const persone = d.debiti.filter((x) => x.saldo !== 0).sort((a, b) => Math.abs(b.saldo) - Math.abs(a.saldo));
  const saldo = persone.reduce((s, x) => s + x.saldo, 0);
  const frase = d.ok ? fraseSoldi({ patrimonio: latest?.netWorth ?? null, precedente: prec?.netWorth ?? null, speseMese: t ? t.month : null, mesePrima: t?.lastMonthToDate ?? null }) : "";

  const mese = new Date().toLocaleDateString("it-IT", { month: "long" });
  const budgetTot = Object.values(d.budgets || {}).reduce((a, v) => a + (Number(v) > 0 ? Number(v) : 0), 0);
  const mostra = (id) => !parte || parte === id;

  if (parte === "radice") {
    return (
      <div className="soldi2 privacy-sensitive">
        {/* (7 dic) una scheda sola: il patrimonio, poi le spese del mese con "dove sono andati" */}
        <section className="soldi2-scheda" aria-label="Patrimonio e spese">
          <span className="soldi2-et">Patrimonio</span>
          <b className="soldi2-tot">{!d.ok ? "…" : latest ? eur(latest.netWorth) : "—"}</b>
          {d.ok && !latest && onPatrimonio
            ? <button type="button" className="soldi2-aggiungi" onClick={onPatrimonio}>Aggiungi il patrimonio ›</button>
            : <span className="soldi2-righina"><span>{delta ? `${con(delta)} dall'ultima istantanea` : latest ? "Nessuna variazione" : d.ok ? "Nessuna istantanea ancora" : ""}</span></span>}
          <hr className="soldi2-riga" />
          <span className="soldi2-et">Spese di {mese}</span>
          <b className="soldi2-tot soldi2-tot-2">{!d.ok ? "…" : t ? eur(t.month) : "—"}</b>
          {budgetTot > 0 && t ? (
            <>
              <span className="soldi2-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, t.month / budgetTot) * 100)} aria-label="Spese rispetto al budget"><i className={t.month > budgetTot ? "sopra" : ""} style={{ width: `${Math.min(1, t.month / budgetTot) * 100}%` }} /></span>
              <span className="soldi2-righina"><span>Budget {eur(budgetTot)}</span></span>
            </>
          ) : (
            <span className="soldi2-righina"><span>{t ? `oggi ${eur(t.today)} · 7 giorni ${eur(t.week)}` : ""}</span><span>{vsMese == null ? "" : vsMese === 0 ? "come il mese scorso" : `${vsMese > 0 ? "+" : "−"} ${eur(Math.abs(vsMese))} sul mese scorso`}</span></span>
          )}
          {categorieMese.length > 0 && <CiambellaSpese titolo="Spese del mese per categoria" fette={fetteCiambella(categorieMese).map((f) => ({ ...f, nome: senzaEmoji(f.nome) }))} formato={(v) => eur(v)} centro={t ? eur(t.month) : ""} sotto={`a ${mese}`} />}
        </section>
      </div>
    );
  }

  return (
    <>
      {!parte && <header className="corpo-testa">
        <h1 className="home-frase privacy-sensitive">{d.ok ? frase : " "}</h1>
      </header>}
      <div className="soldi-banca privacy-sensitive">
        {mostra("patrimonio") && <section className={`rq soldi-b-patrimonio${senzaRip ? " tutta" : ""}`} aria-label="Patrimonio netto">
          <span className="rq-et"><IconTrendUp /> Patrimonio</span>
          <span className="rq-grande">{!d.ok ? "…" : latest ? eur(latest.netWorth) : "—"}</span>
          {punti.length >= 2
            ? <AreaChart points={punti} format={(v) => eur(v)} fill timeScale estremi />
            : <span className="rq-nota">{delta ? `${con(delta)} dall'ultima istantanea` : latest ? "Nessuna variazione" : "Nessuna istantanea ancora"}</span>}
        </section>}

        {/* La ripartizione si mostra solo se dice qualcosa: con tutto in una voce sola (un anello pieno "Liquidità 100%") occupava 316 px per niente */}
        {mostra("patrimonio") && !senzaRip && (
        <section className="rq soldi-b-ripartizione" aria-label="Ripartizione">
          <span className="rq-et"><IconDatabase /> Ripartizione</span>
          {liq + inv > 0 ? (
            <>
              <Ciambella parti={[{ nome: "Liquidità", valore: liq, colore: "var(--green)" }, { nome: "Investito", valore: inv, colore: "var(--accent)" }]} />
              <ul className="soldi-leg">
                <li><i style={{ background: "var(--green)" }} />Liquidità<b>{pl}%</b></li>
                <li><i style={{ background: "var(--accent)" }} />Investito<b>{100 - pl}%</b></li>
              </ul>
            </>
          ) : <span className="rq-nota">{d.ok ? "Nessuna voce ancora" : "…"}</span>}
        </section>
        )}

        {mostra("budget") && <section className="rq soldi-b-spese" aria-label="Spese del mese">
          <span className="rq-et"><IconReceipt /> Spese del mese</span>
          <span className="soldi-b-tot"><b>{!d.ok ? "…" : t ? eur(t.month) : "—"}</b>
            <span className="rq-nota">{vsMese == null ? "" : vsMese === 0 ? "come il mese scorso" : `${eur(Math.abs(vsMese))} ${vsMese > 0 ? "più" : "meno"} del mese scorso`}</span></span>
          {t && <span className="rq-nota">oggi {eur(t.today)} · ultimi 7 giorni {eur(t.week)}</span>}
          {/* nuova struttura (5 dic 2026, tappa 3): dove sono andati i soldi del mese, a ciambella */}
          {haFunzione("struttura2") && !parte && categorieMese.length > 1 && <CiambellaSpese titolo="Spese del mese per categoria" fette={fetteCiambella(categorieMese).map((f) => ({ ...f, nome: senzaEmoji(f.nome) }))} formato={(v) => eur(v)} centro={t ? eur(t.month) : ""} sotto="questo mese" />}
          {conBudget.length + categorie.length > 0 ? (
            <ul className="soldi-barre">
              {conBudget.map((r) => (
                <li key={r.categoria} className={`bud ${r.stato}`} title={`Tetto mensile ${eur(r.budget)}`}>
                  <span>{senzaEmoji(r.categoria)}</span>
                  <span className="soldi-barra"><i style={{ width: `${Math.min(1, r.perc) * 100}%` }} /></span>
                  <b>{eur(r.speso)} <small>/ {eur(r.budget)}</small></b>
                  <em className="bud-resta">{testoBudget(r, eur)}</em>
                </li>
              ))}
              {categorie.map((c) => (
                <li key={c.category}>
                  <span>{senzaEmoji(c.category)}</span>
                  <span className="soldi-barra"><i style={{ width: `${(c.total / massimo) * 100}%` }} /></span>
                  <b>{eur(c.total)}</b>
                </li>
              ))}
            </ul>
          ) : <span className="rq-nota">{d.ok ? "Nessuna spesa registrata questo mese" : ""}</span>}
          {d.ok && conBudget.length === 0 && categorie.length > 0 && <span className="rq-nota">Per vedere qui un tetto: Spese → «Budget e confronto per categoria».</span>}
        </section>}

        {mostra("persone") && <section className="rq soldi-b-persone" aria-label="Con le persone">
          <span className="rq-et"><IconHandshake /> Con le persone</span>
          <span className="soldi-b-tot"><b>{!d.ok ? "…" : saldo === 0 ? "In pari" : eur(Math.abs(saldo))}</b>
            <span className="rq-nota">{saldo > 0 ? "ti devono, in tutto" : saldo < 0 ? "devi, in tutto" : ""}</span></span>
          {persone.length > 0 ? (
            <ul className="soldi-persone">
              {persone.slice(0, 5).map((p) => (
                <li key={p.id}><span>{p.persona}</span><b className={p.saldo < 0 ? "red" : "green"}>{p.saldo < 0 ? "−" : "+"} {eur(Math.abs(p.saldo))}</b></li>
              ))}
            </ul>
          ) : <span className="rq-nota">{d.ok ? "Nessun conto aperto" : ""}</span>}
        </section>}
      </div>
    </>
  );
}
