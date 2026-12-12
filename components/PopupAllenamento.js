"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

// Il popup dell'allenamento, come su Lyfta (13 nov 2026): per ogni esercizio TUTTE le serie, con ripetizioni e peso. Le voci che arrivano
// da Lyfta hanno l'elenco `serie`; quelle scritte a mano hanno solo "3 × 10 a 50 kg" e si mostrano come una riga sola.
const kg = (n) => `${String(n).replace(".", ",")} kg`;

function quando(data) {
  const d = new Date(`${data}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return data;
  return new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(d);
}

export default function PopupAllenamento({ titolo, data, voci, oggi, meta, onTogli, onClose }) {
  useBodyScrollLock(true);
  useEffect(() => {
    const su = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", su);
    return () => window.removeEventListener("keydown", su);
  }, [onClose]);

  const totSerie = voci.reduce((n, v) => n + (v.serie?.length || v.sets || 0), 0);
  if (typeof document === "undefined") return null;
  // Su document.body: dentro la scheda (che ha un'animazione con transform) "position: fixed" non copre lo schermo ma la scheda, e il
  // popup finiva sotto il bordo (verificato). Gli stili restano, perché data-look sta su <html>.
  return createPortal(
    <div className="pal-popup-sfondo" onClick={onClose}>
      <div className="pal-popup" role="dialog" aria-modal="true" aria-label="Allenamento" onClick={(e) => e.stopPropagation()}>
        <div className="pal-popup-testa">
          <div>
            <h3>{titolo || (data === oggi ? "Allenamento di oggi" : "Allenamento")}</h3>
            <span className="dim">{quando(data)} · {meta || `${voci.length} ${voci.length === 1 ? "esercizio" : "esercizi"} · ${totSerie} serie`}</span>
          </div>
          <button type="button" className="pal-popup-chiudi" onClick={onClose} aria-label="Chiudi">×</button>
        </div>
        <div className="pal-popup-corpo">
          {voci.map((v) => (
            <section key={v.at || v.exercise} className="pal-popup-es">
              <h4 className="pal-popup-nome">
                <span className="pal2-img" aria-hidden="true">{v.immagine ? <img src={v.immagine} alt="" decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <i>🏋</i>}</span>
                <span className="pal-popup-nometesto">{v.exercise}{v.stato === "record" ? " 🏆" : ""}</span>
                {onTogli && !v.allenamento ? <button type="button" className="pal-popup-togli" onClick={() => onTogli(v.at)} aria-label={`Togli ${v.exercise}`}>Togli</button> : null}
              </h4>
              {v.serie?.length ? (
                <ol>
                  {v.serie.map((s, i) => (
                    <li key={i}><span className="pal-popup-n">{i + 1}</span><span>{s.weight != null ? <b>{kg(s.weight)}</b> : <b>corpo libero</b>}</span><span className="pal-popup-x">× {s.reps}</span></li>
                  ))}
                </ol>
              ) : (
                <p className="pal-popup-riga">{v.sets} × {v.reps}{v.weight != null ? ` a ${kg(v.weight)}` : ""}</p>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
