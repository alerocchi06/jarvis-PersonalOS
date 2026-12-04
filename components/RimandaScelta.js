"use client";

import { useEffect, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { giorniProposti, conGiorno, fasciaPer, giornoDi } from "@/lib/rimanda";
import { avvisaNonSalvato } from "@/lib/avviso";

// "Rimanda furbo" (dic 2026, idea 26): i prossimi sette giorni con quanto sono pieni (ore di impegni e task già rimandati lì),
// il più libero in evidenza. Un tocco su un giorno salva il giorno come etichetta del task (lib/rimanda.js). Nessuna AI:
// legge il calendario e i task che l'app ha già in cache. Chi lo usa: components/ScreenCRM.js (pannello del task e scorrimento).
const etichetta = (data) => new Date(`${data}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });

export default function RimandaScelta({ task, onChiudi, onFatto }) {
  const [giorni, setGiorni] = useState(null);
  const [salvo, setSalvo] = useState(null);
  const oggi = getTodayKey();

  useEffect(() => {
    let vivo = true;
    Promise.all([cachedFetch("/api/calendar", { ttlMs: 60000 }).catch(() => null), cachedFetch("/api/tasks", { ttlMs: 60000 }).catch(() => null)])
      .then(([cal, tasks]) => {
        if (!vivo) return;
        setGiorni(giorniProposti({ eventi: cal?.events || [], tasks: Array.isArray(tasks) ? tasks : tasks?.tasks || [], oggi }));
      });
    return () => { vivo = false; };
  }, [oggi]);

  async function scegli(data) {
    if (salvo) return;
    setSalvo(data || "togli");
    const patch = data ? { tags: conGiorno(task.tags, data), fascia: fasciaPer(data, oggi) } : { tags: conGiorno(task.tags, null) };
    try {
      const r = await fetch(`/api/tasks/${task.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      if (!r.ok) throw new Error("fallito");
      onFatto?.({ ...task, ...patch });
    } catch {
      avvisaNonSalvato("il rimando del task");
      setSalvo(null);
    }
  }

  const giaGiorno = giornoDi(task);
  return (
    <div className="uni-popover rimanda" role="dialog" aria-label={`Rimanda «${task.title}»`}>
      <h3 className="card-title">Rimanda a…</h3>
      <p className="rimanda-titolo">{task.title}</p>
      {!giorni ? <p className="rimanda-nota">Guardo il calendario…</p> : (
        <div className="rimanda-lista">
          {giorni.map((g) => (
            <button key={g.data} type="button" className={`rimanda-giorno${g.meno ? " meno" : ""}${giaGiorno === g.data ? " ora" : ""}`} onClick={() => scegli(g.data)} disabled={!!salvo}>
              <span className="rimanda-data">{etichetta(g.data)}</span>
              <span className="rimanda-carico">
                {g.impegni ? `${g.impegni} ${g.impegni === 1 ? "impegno" : "impegni"}${g.ore ? ` · ${String(g.ore).replace(".", ",")} h` : ""}` : "libero"}
                {g.task ? ` · ${g.task} task` : ""}
              </span>
              {g.meno && <span className="rimanda-badge">il più libero</span>}
              {salvo === g.data && <span className="rimanda-badge">salvo…</span>}
            </button>
          ))}
        </div>
      )}
      <div className="uni-popover-actions">
        {giaGiorno && <button type="button" className="ghost" onClick={() => scegli(null)} disabled={!!salvo}>Togli il giorno</button>}
        <button type="button" className="ghost" onClick={onChiudi}>Annulla</button>
      </div>
    </div>
  );
}
