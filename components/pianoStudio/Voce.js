"use client";

import { giornoScritto } from "@/lib/pianoStudioModifica";
import { giornoCorto, shortDate } from "./date";

// la scritta piccola sotto una voce: dove è finita (se saltata) o da dove viene (se spostata)
export function Sposta({ v, k, dove }) {
  if (v.stato === "saltato") { const a = dove.get(`${v.materia}|${v.testo}|${k}`); return <small className="ps-sposta">{a ? `saltato → ${giornoCorto(a)}` : "saltato"}</small>; }
  if (v.spostata && v.origine && v.stato !== "fatto") return <small className="ps-sposta">dal {shortDate(v.origine)}</small>;
  if (v.fisso && v.stato === "da fare") return <small className="ps-sposta">messa qui da te</small>;
  return null;
}

// Una voce del calendario: si tocca per segnarla fatta; nel calendario scritto a mano si TRASCINA su un altro giorno (o nel
// cestino) e la matita apre la scheda con le altre modifiche (testo, fatto a metà, sposta a una data). Le voci già fatte non si
// trascinano: sono storia.
export function Voce({ v, k, colorOf, dove, onToggle, t, onApri, modificabile, onTastiera }) {
  const dato = { da: giornoScritto(v, k), materia: v.materia, testo: v.testo, fascia: v.fascia || null, mostrato: k };
  const trascinabile = modificabile && v.tipo === "manuale" && v.stato !== "fatto";
  const inViaggio = t.trascinato && t.trascinato.da === dato.da && t.trascinato.materia === v.materia && t.trascinato.testo === v.testo;
  return (
    <span className={`ps-voce${inViaggio ? " in-viaggio" : ""}`}>
      <button type="button" className={`ps-item ${v.tipo} ${v.stato}`} style={{ "--bar-color": `var(${colorOf(v.materia)})` }} aria-pressed={v.stato === "fatto"}
        title={v.stato === "fatto" ? "Fatto: tocca per togliere la spunta" : trascinabile ? "Tocca per segnarlo fatto, trascinalo per spostarlo" : "Tocca per segnarlo fatto"}
        {...(trascinabile ? t.sorgente(dato) : {})} onClick={() => onToggle(k, v)}
        // da tastiera: Alt+← / Alt+→ sposta la voce al giorno prima/dopo che va bene, Alt+↑ / Alt+↓ fra mattina e pomeriggio
        onKeyDown={trascinabile && onTastiera ? (e) => { if (!e.altKey || !/^Arrow/.test(e.key)) return; e.preventDefault(); onTastiera(dato, e.key); } : undefined}
        aria-keyshortcuts={trascinabile && onTastiera ? "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown" : undefined}>
        <span className="ps-check" aria-hidden="true">{v.stato === "fatto" ? "✓" : ""}</span><b>{v.materia}</b> {v.testo}{v.nota ? <span className="ps-voce-nota"> · {v.nota}</span> : null}<Sposta v={v} k={k} dove={dove} />
      </button>
      {modificabile && v.tipo === "manuale" && <button type="button" className="ps-voce-mod" aria-label={`Modifica ${v.materia} ${v.testo}`} title="Modifica" onClick={() => onApri(k, v)}>✎</button>}
    </span>
  );
}

// Sul giorno saltato resta scritto dove hai messo la voce trascinandola ("↪ Fisica File 08 · spostata da te → gio 26")
export function Tracce({ lista }) {
  if (!lista?.length) return null;
  return lista.map((x, i) => <span key={i} className="ps-traccia">↪ <b>{x.materia}</b> {x.testo} · spostata da te → {giornoCorto(x.a)}</span>);
}
