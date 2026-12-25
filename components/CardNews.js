"use client";

import { useCallback, useEffect, useState } from "react";
import { quantoFa } from "@/lib/news";
import { getTodayKey } from "@/lib/date";

// Le news (18 nov 2026), impaginate come la prima pagina di un giornale online: testata, sezioni, un'apertura con la foto grande,
// poi le altre notizie a schede. Titoli, foto e sommari vengono dai feed dei giornali (lib/news.js), SENZA intelligenza artificiale.
// Si caricano all'apertura della pagina (è una semplice lettura) e con il pulsante Aggiorna.
// `compatta`: il riquadro della Home, con la notizia d'apertura e quattro titoli.

function Foto({ v, classe = "" }) {
  const [rotta, setRotta] = useState(false);
  return (
    <span className={`nw-foto ${classe}`} aria-hidden="true">
      {v.immagine && !rotta
        ? <img src={v.immagine} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setRotta(true)} />
        : <span className="nw-foto-vuota">{(v.fonte || "N").slice(0, 1)}</span>}
    </span>
  );
}

const Kicker = ({ v }) => <span className="nw-kicker">{[v.tema, v.fonte].filter(Boolean).join(" · ")}{v.quando ? <time dateTime={v.quando}> · {quantoFa(v.quando)}</time> : null}</span>;

function Apertura({ v, grande = true }) {
  return (
    <a className={`nw-apertura${grande ? "" : " piccola"}`} href={v.link} target="_blank" rel="noopener noreferrer">
      <Foto v={v} classe="nw-foto-16-9" />
      <span className="nw-testo">
        <Kicker v={v} />
        <span className="nw-titolo">{v.titolo}</span>
        {grande && v.sommario && <span className="nw-sommario">{v.sommario}</span>}
      </span>
    </a>
  );
}

function Riga({ v }) {
  return (
    <a className="nw-riga" href={v.link} target="_blank" rel="noopener noreferrer">
      <span className="nw-testo"><Kicker v={v} /><span className="nw-titolo">{v.titolo}</span></span>
      <Foto v={v} classe="nw-foto-mini" />
    </a>
  );
}

function Scheda({ v }) {
  return (
    <a className="nw-scheda" href={v.link} target="_blank" rel="noopener noreferrer">
      <Foto v={v} classe="nw-foto-16-10" />
      <span className="nw-testo"><Kicker v={v} /><span className="nw-titolo">{v.titolo}</span></span>
    </a>
  );
}

// L'apertura (la prima con la foto), le tre notizie accanto e il resto a schede
function Pagina({ voci }) {
  const i = Math.max(0, voci.findIndex((v) => v.immagine));
  const apertura = voci[i];
  const resto = voci.filter((_, n) => n !== i);
  if (!apertura) return null;
  return (
    <>
      <div className="nw-prima">
        <Apertura v={apertura} />
        <div className="nw-lato">{resto.slice(0, 3).map((v) => <Riga key={v.link} v={v} />)}</div>
      </div>
      {resto.length > 3 && <div className="nw-griglia">{resto.slice(3).map((v) => <Scheda key={v.link} v={v} />)}</div>}
    </>
  );
}

// Gli interessi: una rubrica per argomento (Inter, F1, Mercati...)
function Rubriche({ voci }) {
  const temi = [...new Set(voci.map((v) => v.tema || ""))];
  return temi.map((t) => {
    const mie = voci.filter((v) => (v.tema || "") === t);
    return (
      <section key={t} className="nw-rubrica">
        {t && <h3 className="nw-rubrica-titolo">{t}</h3>}
        <div className="nw-griglia">{mie.map((v) => <Scheda key={v.link} v={v} />)}</div>
      </section>
    );
  });
}

export default function CardNews({ active, compatta = false, onApri }) {
  const [dati, setDati] = useState(null);
  const [errore, setErrore] = useState(false);
  const [caricando, setCaricando] = useState(false);
  const [sezione, setSezione] = useState("generali");

  const carica = useCallback(async () => {
    setCaricando(true);
    try {
      const url = compatta ? "/api/news?compatto=1" : "/api/news";
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw new Error("http");
      setDati(await r.json());
      setErrore(false);
    } catch {
      setErrore(true);
    } finally {
      setCaricando(false);
    }
  }, [compatta]);

  useEffect(() => {
    if (!active || dati || caricando || errore) return undefined;
    if (!compatta) { carica(); return undefined; }
    const t = setTimeout(carica, 120);
    return () => clearTimeout(t);
  }, [active, compatta, dati, caricando, errore, carica]);

  const sezioni = dati?.sezioni || [];
  const corrente = sezioni.find((s) => s.id === sezione) || sezioni[0];
  const generali = sezioni.find((s) => s.id === "generali")?.voci || [];
  const data = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${getTodayKey()}T12:00:00`));
  const ora = dati?.aggiornato ? new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(dati.aggiornato)) : "";

  if (compatta) {
    const i = Math.max(0, generali.findIndex((v) => v.immagine));
    const apertura = generali[i];
    const altre = generali.filter((_, n) => n !== i).slice(0, 4);
    return (
      <div className="card news nw nw-compatta">
        <div className="card-head">
          <h3 className="card-title">News</h3>
          {onApri && <button type="button" className="uni-add-btn" onClick={onApri}>tutte ›</button>}
        </div>
        {!dati && !errore && <p className="dim nw-vuoto">Carico i titoli…</p>}
        {errore && !dati && <p className="dim nw-vuoto">Non riesco a leggere le news adesso.</p>}
        {apertura && <Apertura v={apertura} grande={false} />}
        <div className="nw-lato">{altre.map((v) => <Riga key={v.link} v={v} />)}</div>
      </div>
    );
  }

  return (
    <div className="card c12 news nw">
      <header className="nw-testata">
        <div>
          <span className="nw-data">{data}</span>
          <h2 className="nw-nome">News</h2>
        </div>
        <button type="button" className="uni-add-btn" onClick={carica} disabled={caricando}>{caricando ? "carico…" : "aggiorna"}</button>
      </header>
      {sezioni.length > 0 && (
        <nav className="nw-sezioni" role="tablist" aria-label="Sezione delle news">
          {sezioni.map((s) => <button key={s.id} type="button" role="tab" aria-selected={corrente?.id === s.id} className={corrente?.id === s.id ? "on" : ""} onClick={() => setSezione(s.id)}>{s.etichetta}</button>)}
        </nav>
      )}
      {errore && !dati && <p className="dim nw-vuoto">Non riesco a leggere le news adesso. Riprova tra poco.</p>}
      {!dati && !errore && <p className="dim nw-vuoto">Carico i titoli…</p>}
      {dati && corrente && corrente.voci.length === 0 && <p className="dim nw-vuoto">Nessuna notizia da mostrare.</p>}
      {corrente && (corrente.id === "interessi" ? <Rubriche voci={corrente.voci} /> : <Pagina voci={corrente.voci} />)}
      {ora && <div className="dim nw-piede">Aggiornate alle {ora}. Titoli e foto dei giornali, con il link all'articolo originale.</div>}
    </div>
  );
}
