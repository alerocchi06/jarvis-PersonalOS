"use client";

// La bozza del piano di studio scritto a mano: le modifiche trascinate (o scelte dalla matita) non ancora salvate, come lista di
// operazioni (lib/pianoStudioModifica.js). Qui stanno: la ripresa dopo una ricarica, il Salva (rifatto sul piano appena riletto
// dal server), "Annulla il salvataggio" per 10 minuti e "prima la bozza" (una spunta con modifiche in sospeso le salva prima).
// Usato da components/PianoStudioCard.js.
import { useEffect, useMemo, useState } from "react";
import { applicaOperazioni, potaTracce } from "@/lib/pianoStudioModifica";

export function useBozzaPiano({ plan, ctx, oggi, university, persist, annuncia }) {
  // Le modifiche trascinate (o scelte dalla matita) non ancora salvate: una lista di operazioni (lib/pianoStudioModifica.js).
  // Il calendario le mostra già fatte; "Salva" le rifà sul piano appena riletto dal server, "Annulla" le butta.
  const [ops, setOps] = useState([]);
  const [erroreBozza, setErroreBozza] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [ripresa, setRipresa] = useState(false);   // la bozza è stata ripresa dalla volta scorsa
  const [ultimo, setUltimo] = useState(null);      // l'ultimo salvataggio, annullabile per 10 minuti: { prima, dopo, fino }
  const planVisto = useMemo(() => (plan && ops.length ? applicaOperazioni(plan, ops, ctx).plan || plan : plan), [plan, ops, ctx]);

  // La bozza sopravvive a una ricarica o a un'app chiusa: si tiene sul telefono (solo per oggi) e si riprende alla riapertura,
  // se si applica ancora al piano. Chiudere la pagina con modifiche non salvate chiede conferma.
  const CHIAVE_BOZZA = "jarvis:bozza-piano";
  useEffect(() => {
    if (!plan) return;
    try {
      const b = JSON.parse(localStorage.getItem(CHIAVE_BOZZA) || "null");
      if (b?.giorno === oggi && Array.isArray(b.ops) && b.ops.length && !applicaOperazioni(plan, b.ops, ctx).errore) { setOps(b.ops); setRipresa(true); }
      else localStorage.removeItem(CHIAVE_BOZZA);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(plan)]);
  useEffect(() => {
    try {
      if (ops.length) localStorage.setItem(CHIAVE_BOZZA, JSON.stringify({ giorno: oggi, ops }));
      else localStorage.removeItem(CHIAVE_BOZZA);
    } catch {}
    if (!ops.length) return undefined;
    const avvisa = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", avvisa);
    return () => window.removeEventListener("beforeunload", avvisa);
  }, [ops, oggi]);
  // "Annulla il salvataggio" resta per 10 minuti
  useEffect(() => {
    if (!ultimo) return undefined;
    const id = setTimeout(() => setUltimo(null), Math.max(0, ultimo.fino - Date.now()));
    return () => clearTimeout(id);
  }, [ultimo]);

  // una modifica in più nella bozza: si prova subito su tutta la fila, così un errore si vede adesso e non al "Salva"
  function aggiungi(op) {
    const r = applicaOperazioni(plan, [...ops, op], ctx);
    if (r.errore) return r.errore;
    setOps((o) => [...o, op]);
    setErroreBozza("");
    return null;
  }
  // più modifiche insieme (un piano incollato): entrano tutte o nessuna
  function aggiungiTutte(lista) {
    const r = applicaOperazioni(plan, [...ops, ...lista], ctx);
    if (r.errore) return r.errore;
    setOps((o) => [...o, ...lista]);
    setErroreBozza("");
    return null;
  }
  const perUtente = (m) => Object.assign(new Error(m), { perUtente: true });
  // la parte del piano che le modifiche cambiano: è quella che "Annulla il salvataggio" rimette com'era
  const parteModificabile = (p) => ({ manuali: p.manuali || null, fatti: p.fatti || null, tracce: p.tracce || null, postiTolti: p.postiTolti || null });
  async function salvaBozza() {
    const lista = ops;
    setSalvando(true);
    let prima = null, dopo = null;
    const ok = await persist({ ...university, studyPlan: planVisto }, (u) => {
      if (!u.studyPlan) throw perUtente("il piano di studio non c'è più.");
      const r = applicaOperazioni(u.studyPlan, lista, ctx);
      if (r.errore) throw perUtente(r.errore);
      const nuovo = potaTracce(r.plan, oggi);   // le tracce più vecchie di 30 giorni non servono più
      prima = parteModificabile(u.studyPlan);
      dopo = parteModificabile(nuovo);
      return { ...u, studyPlan: nuovo };
    });
    setSalvando(false);
    if (ok) { setOps([]); setRipresa(false); setUltimo({ prima, dopo, quante: lista.length, fino: Date.now() + 10 * 60000 }); }
    return ok;
  }
  // Annulla il salvataggio: rimette il calendario com'era, ma solo se nel frattempo non è cambiato altro (una spunta da un altro
  // dispositivo, un'altra modifica): in quel caso lo dice, invece di cancellare quelle cose.
  async function annullaSalvataggio() {
    const u0 = ultimo;
    if (!u0) return;
    const ok = await persist({ ...university, studyPlan: { ...plan, ...u0.prima } }, (u) => {
      if (!u.studyPlan) throw perUtente("il piano di studio non c'è più.");
      if (JSON.stringify(parteModificabile(u.studyPlan)) !== JSON.stringify(u0.dopo)) throw perUtente("il piano è cambiato dopo il salvataggio (una spunta o un'altra modifica): annullare ora cancellerebbe anche quelle.");
      return { ...u, studyPlan: { ...u.studyPlan, ...u0.prima } };
    });
    if (ok) setUltimo(null);
  }

  // trascina e rilascia: su un giorno (e, sul computer, su mattina o pomeriggio) per spostare, nel cestino per togliere

  // Con modifiche in sospeso, un tocco (spunta o giorno libero) le salva PRIMA, poi fa il suo lavoro: niente più "salva prima".
  // Dopo il salvataggio il piano sul server è proprio quello mostrato (planVisto), quindi la spunta cade sulla voce giusta.
  async function primaLaBozza() {
    if (!ops.length) return true;
    const quante = ops.length;
    const ok = await salvaBozza();
    if (ok) annuncia(`Ho salvato anche ${quante === 1 ? "la modifica in sospeso" : `le ${quante} modifiche in sospeso`}.`);
    return ok;
  }

  return { ops, setOps, planVisto, erroreBozza, setErroreBozza, salvando, ripresa, setRipresa, ultimo, setUltimo, aggiungi, aggiungiTutte, salvaBozza, annullaSalvataggio, primaLaBozza };
}
