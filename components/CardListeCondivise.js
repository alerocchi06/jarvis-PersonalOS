"use client";

import { useCallback, useEffect, useState } from "react";
import { avvisaNonSalvato } from "@/lib/avviso";
import { useDueTocchi } from "@/lib/dueTocchi";

// Liste condivise (dic 2026, idea 28): le mie liste, che i Jarvis collegati (Profilo2, Profilo3) vedono e spuntano, e le loro liste, che
// vedo e spunto io. Dati: /api/liste (lib/listeCondiviseServer.js). Chi la usa: components/ScreenCRM.js (pagina Task).
const nuovoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function Lista({ lista, proprietario, onOp, dueTocchi }) {
  const [testo, setTesto] = useState("");
  const fatte = lista.voci.filter((v) => v.fatto).length;
  return (
    <div className="lc-lista">
      <div className="lc-testa">
        <h4>{lista.nome}</h4>
        <span className="dim lc-conto">{fatte}/{lista.voci.length}</span>
        {fatte > 0 && <button type="button" className="lc-piccolo" onClick={() => onOp({ tipo: "svuota-fatte", lista: lista.id })}>togli le fatte</button>}
        {proprietario && (
          <button type="button" className={`lc-piccolo${dueTocchi.armato === `lista-${lista.id}` ? " in-conferma" : ""}`} onClick={() => { if (dueTocchi.chiedi(`lista-${lista.id}`)) onOp({ tipo: "elimina", lista: lista.id }); }}>
            {dueTocchi.armato === `lista-${lista.id}` ? "elimina?" : "elimina"}
          </button>
        )}
      </div>
      <ul className="lc-voci">
        {lista.voci.map((v) => (
          <li key={v.id} className={v.fatto ? "fatta" : ""}>
            <label>
              <input type="checkbox" checked={v.fatto} onChange={() => onOp({ tipo: "spunta", lista: lista.id, voce: v.id, fatto: !v.fatto })} />
              <span className="lc-testo">{v.testo}</span>{v.da && <span className="dim lc-da">{v.da}</span>}
            </label>
            <button type="button" className="lc-x" aria-label={`Togli ${v.testo}`} onClick={() => onOp({ tipo: "togli", lista: lista.id, voce: v.id })}>×</button>
          </li>
        ))}
      </ul>
      <form className="lc-nuova-voce" onSubmit={(e) => { e.preventDefault(); const t = testo.trim(); if (!t) return; setTesto(""); onOp({ tipo: "aggiungi", lista: lista.id, id: nuovoId(), testo: t }); }}>
        <input value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="+ aggiungi" aria-label={`Aggiungi a ${lista.nome}`} />
      </form>
    </div>
  );
}

export default function CardListeCondivise({ active }) {
  const [dati, setDati] = useState(null);
  const [nome, setNome] = useState("");
  const dueTocchi = useDueTocchi();

  const carica = useCallback(() => fetch("/api/liste", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setDati(d)).catch(() => {}), []);
  useEffect(() => { if (active) carica(); }, [active, carica]);

  async function op(o, peerId = null) {
    try {
      const r = await fetch("/api/liste", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: o, peerId }) });
      if (!r.ok) throw new Error("fallito");
      const { liste } = await r.json();
      setDati((d) => (peerId ? { ...d, collegati: d.collegati.map((c) => (c.peerId === peerId ? { ...c, liste } : c)) } : { ...d, mie: liste }));
    } catch {
      avvisaNonSalvato("la lista condivisa");
      carica();
    }
  }

  if (!dati) return null;
  return (
    <div className="card c12" id="card-liste-condivise">
      <div className="card-head"><h3 className="card-title">Liste condivise</h3></div>
      <p className="dim lc-nota">
        {dati.collegati.length
          ? `Le tue liste le vedono e spuntano anche ${dati.collegati.map((c) => c.nome).join(" e ")}.`
          : "Collega il Jarvis di un'altra persona (Impostazioni → Collegamenti) e le vostre liste diventano comuni."}
      </p>
      <div className="lc-griglia">
        {dati.mie.map((l) => <Lista key={l.id} lista={l} proprietario onOp={(o) => op(o)} dueTocchi={dueTocchi} />)}
        <form className="lc-nuova-lista" onSubmit={(e) => { e.preventDefault(); const n = nome.trim(); if (!n) return; setNome(""); op({ tipo: "nuova", id: nuovoId(), nome: n }); }}>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="+ nuova lista (es. Spesa di casa)" aria-label="Nome della nuova lista" />
        </form>
      </div>
      {dati.collegati.map((c) => (
        <div key={c.peerId} className="lc-collegato">
          <h4 className="lc-di">Di {c.nome}{c.errore ? ` — ${c.errore}` : ""}</h4>
          {!c.errore && c.liste.length === 0 && <p className="dim lc-nota">Nessuna lista condivisa.</p>}
          <div className="lc-griglia">
            {c.liste.map((l) => <Lista key={l.id} lista={l} proprietario={false} onOp={(o) => op(o, c.peerId)} dueTocchi={dueTocchi} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
