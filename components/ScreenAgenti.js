"use client";

import { useEffect, useState } from "react";
import { APP } from "@/lib/app";
import { fraseAgenti } from "@/lib/agentiFrase";
import { avvisaNonSalvato } from "@/lib/avviso";
import { useDueTocchi } from "@/lib/dueTocchi";
import { BOT_MAC_PREDEFINITI } from "@/lib/mausbotPonte";
import TitoloGrande from "./TitoloGrande";

// Chi risponde alle tue domande e cosa fa ognuno: una scheda per agente
// (cosa fa, dove gira, quanto ha lavorato negli ultimi 30 giorni) e sotto le
// ultime risposte con gli strumenti usati. I dati arrivano dal registro
// (migrazione 057) con una lettura sola all'apertura — mai un giro periodico.
function fmtWhen(iso) {
  if (!iso) return "mai";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "adesso";
  if (min < 60) return `${min} min fa`;
  if (min < 1440) return `${Math.round(min / 60)} h fa`;
  return `${Math.round(min / 1440)} g fa`;
}

const PROVIDER_LABEL = { claude: "Claude", groq: "Groq (gratis)", gemini: "Gemini (gratis)", classico: "Claude (modo classico)" };

export default function ScreenAgenti({ active }) {
  const haBotMac = APP.id === "jarvis";
  // Le schede degli agenti: sul telefono righe chiuse (si aprono al tocco), sullo schermo largo già aperte
  const [apertiDi] = useState(() => typeof window !== "undefined" && window.innerWidth >= 900);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [missioni, setMissioni] = useState([]);
  const [macInfo, setMacInfo] = useState(null);
  const dueTocchi = useDueTocchi();

  function load() {
    // le missioni (obiettivi grandi con i loro passi) e a che punto sono
    fetch("/api/missioni").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.missioni) setMissioni(d.missioni); }).catch(() => {});
    fetch("/api/agents")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setData(d); setError(false); })
      .catch(() => setError(true));
    if (haBotMac) {
      fetch("/api/mausbot", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d) setMacInfo(d); })
        .catch(() => {});
    }
  }

  useEffect(() => { if (active) load(); }, [active]);

  async function togli(id) {
    const prima = missioni;
    setMissioni((l) => l.filter((m) => m.id !== id));
    // cancellazione rifiutata: la missione ricompare (è ancora salvata) e si dice
    const r = await fetch("/api/missioni", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!r?.ok) { setMissioni(prima); avvisaNonSalvato("la cancellazione della missione"); }
  }

  const byId = Object.fromEntries((data?.agents || []).map((a) => [a.id, a]));
  const macBots = macInfo?.bots?.length ? macInfo.bots : BOT_MAC_PREDEFINITI;
  const macDocs = macInfo?.docs || [];

  return (
    <section id="screen-agenti" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Agenti</TitoloGrande>
      <header className="corpo-testa">
        <h1 className="home-frase">{data ? fraseAgenti(data.agents || []) : " "}</h1>
      </header>

      {error && <p className="dim">Non riesco a leggere gli agenti — riprova tra poco.</p>}
      {data?.missing && (
        <p className="dim agenti-note">
          Il registro non è ancora attivo: esegui la migrazione <code>057</code> su Supabase per vedere cosa fa ogni agente.
          Gli agenti rispondono lo stesso.
        </p>
      )}
      {data && (
        <p className="dim agenti-note">
          Ogni domanda va all&apos;agente giusto, scelto per parole (nessuna chiamata a pagamento per sceglierlo).
          {data.freeProvider ? ` AI gratuita attiva: ${data.freeProvider}.` : " Nessuna AI gratuita collegata: rispondono tutti con Claude."}
        </p>
      )}

      {haBotMac && (
        <div className="card agenti-mac-card">
          <div className="card-head">
            <h3 className="card-title">Bot sul Mac &amp; Secondo Cervello</h3>
            <span className="agenti-mac-stato">
              <i className={`jm-mac-dot ${macInfo?.occupato ? "work" : macInfo?.macAcceso ? "on" : "off"}`} aria-hidden="true" />
              {macInfo?.occupato ? `${macInfo.occupato} al lavoro` : macInfo?.macAcceso ? "Mac pronto" : "Mac spento"}
            </span>
          </div>
          <p className="dim agenti-mac-sub">
            Lavorano gratis sul tuo Mac in modalità silenziosa e accedono solo a strumenti sicuri (mai soldi, salute o email). Tocca un bot per parlarci subito:
          </p>
          <div className="agenti-mac-pills">
            {macBots.map((b) => (
              <button
                key={b.nome}
                type="button"
                className="agenti-mac-pill"
                title={b.ruolo || "Bot sul Mac"}
                onClick={() => window.dispatchEvent(new CustomEvent("jarvis:open-mode", { detail: { macBot: b.nome } }))}
              >
                <span aria-hidden="true">{b.icona || "🤖"}</span>
                <b>{b.nome}</b>
                {b.ruolo && <small>{b.ruolo}</small>}
              </button>
            ))}
          </div>
          <div className="agenti-mac-docs">
            <span className="dim">📚 Secondo Cervello (<code>Jarvis-Documenti</code>):</span>
            {macDocs.length === 0 ? (
              <span className="dim"> nessun documento ancora — trascina PDF, slide o contratti nella cartella sul Mac (poi usa <code>/doc</code> su WhatsApp).</span>
            ) : (
              <span className="agenti-mac-docs-tags">
                {macDocs.slice(0, 8).map((d) => (
                  <span key={`${d.cartella}/${d.nome}`} className="agenti-mac-doc-tag">{d.cartella} · {d.nome}</span>
                ))}
                {macDocs.length > 8 && <span className="dim">+{macDocs.length - 8} altri</span>}
              </span>
            )}
          </div>
        </div>
      )}

      {missioni.length > 0 && (
        <div className="card agent-recent missioni">
          <div className="card-head"><h3 className="card-title">Missioni</h3></div>
          <ul className="agent-recent-list">
            {missioni.map((m) => (
              <li key={m.id}>
                <div className="agent-recent-top">
                  <span><b>{m.titolo}</b>{m.finita ? " · finita ✓" : ""}</span>
                  <span className="dim">{m.fatti}/{m.totale} · {m.percentuale}%</span>
                </div>
                <div className="mis-bar" role="progressbar" aria-valuenow={m.percentuale} aria-valuemin={0} aria-valuemax={100} aria-label={`Avanzamento di ${m.titolo}`}><i style={{ width: `${m.percentuale}%` }} /></div>
                {m.prossimo && !m.finita && <div className="agent-recent-q">Adesso: {m.prossimo}</div>}
                <details className="mis-passi"><summary className="dim">I passi</summary>
                  <ul>{m.passi.filter((p) => p.stato !== "sparito").map((p, i) => <li key={i} className={p.stato}>{p.stato === "fatto" ? "✓" : "○"} {p.frase}</li>)}</ul>
                </details>
                <button
                  type="button"
                  className={`mis-x${dueTocchi.armato === m.id ? " in-conferma" : ""}`}
                  onClick={() => { if (dueTocchi.chiedi(m.id)) togli(m.id); }}
                >
                  {dueTocchi.armato === m.id ? "Conferma?" : "Togli dall'elenco"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid agenti-grid">
        {(data?.agents || []).map((a) => (
          <details key={a.id} className="card c4 agent-card" open={apertiDi}>
            <summary className="agent-sommario">
              <h3 className="card-title"><span aria-hidden="true">{a.icona}</span> {a.nome}</h3>
              <span className="agent-sub">{a.domande} {a.domande === 1 ? "risposta" : "risposte"}</span>
              <span className={`agent-badge${a.gratis ? " free" : ""}`}>{a.gratis ? "gratis" : "Claude"}</span>
            </summary>
            <p className="agent-role">{a.descrizione}</p>
            <p className="dim agent-tools">Strumenti: {a.strumenti.length ? a.strumenti.join(", ") : "ricerca sul web (niente dati tuoi)"}</p>
            <div className="agent-stats">
              <div><strong>{a.domande}</strong><span>risposte</span></div>
              <div><strong>{a.costoUsd ? `$${a.costoUsd.toFixed(3)}` : "$0"}</strong><span>costo</span></div>
              <div><strong>{a.durataMediaMs ? `${(a.durataMediaMs / 1000).toFixed(1)}s` : "—"}</strong><span>tempo medio</span></div>
              <div><strong>{fmtWhen(a.ultima)}</strong><span>ultima volta</span></div>
            </div>
            {a.strumentiUsati.length > 0 && (
              <p className="dim agent-tools">Usa di più: {a.strumentiUsati.map((t) => `${t.nome} (${t.n})`).join(", ")}</p>
            )}
            {a.fallite > 0 && <p className="agent-fail">{a.fallite} non {a.fallite === 1 ? "è riuscita" : "sono riuscite"}</p>}
          </details>
        ))}
      </div>

      {data && data.recent.length > 0 && (
        <div className="card agent-recent">
          <div className="card-head"><h3 className="card-title">Ultime risposte</h3></div>
          <ul className="agent-recent-list">
            {data.recent.map((r, i) => (
              <li key={i}>
                <div className="agent-recent-top">
                  <span>{byId[r.agent]?.icona} {byId[r.agent]?.nome || r.agent}</span>
                  <span className="dim">{fmtWhen(r.createdAt)} · {PROVIDER_LABEL[r.provider] || r.provider}{r.costUsd ? ` · $${r.costUsd.toFixed(3)}` : ""} · {(r.durationMs / 1000).toFixed(1)}s</span>
                </div>
                <div className="agent-recent-q">{r.question}</div>
                {r.tools.length > 0 && <div className="dim agent-tools">ha letto: {r.tools.join(", ")}</div>}
                {!r.ok && <div className="agent-fail">non è riuscita a rispondere</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
