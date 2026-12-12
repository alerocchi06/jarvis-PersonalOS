"use client";

import { pianoDaUniversita, studioDelGiorno } from "@/lib/pianoStudio";
import { riepilogo } from "@/lib/fsrs";
import { getTodayKey } from "@/lib/date";
import { orarioInCorso } from "@/lib/uniFrase";

// Università sul computer, rifatta da capo (6 dic 2026): il prossimo esame in grande, gli altri esami, le lezioni di oggi, cosa studiare
// oggi e il ripasso. Riceve i dati che la schermata ha già: nessuna lettura in più, nessun modello.
const giorniFra = (da, a) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${da}T12:00:00Z`)) / 86400000);
const dataBreve = (k) => new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

export default function RiepilogoUni({ university, vai }) {
  const oggi = getTodayKey();
  const esami = (university.exams || []).filter((e) => e?.date && e.date >= oggi).sort((a, b) => a.date.localeCompare(b.date));
  const primo = esami[0] || null;
  const giorno = (new Date(`${oggi}T12:00:00`).getDay() + 6) % 7;
  const lezioni = orarioInCorso(university, oggi).filter((c) => c.day === giorno).sort((a, b) => a.start.localeCompare(b.start));
  const piano = university.studyPlan;
  const attivo = Boolean(piano && piano.da && piano.a && piano.materie?.length && oggi >= piano.da);
  const calcolato = attivo ? pianoDaUniversita(piano, university.exams, oggi) : null;
  const studio = calcolato ? studioDelGiorno(calcolato, oggi) : [];
  const carte = riepilogo(university.ripasso, oggi);
  const argomenti = primo?.topics || [];
  const fatti = argomenti.filter((t) => t.done).length;

  return (
    <div className="pcg">
      <section className="pct pct-5 pct-pieno" aria-label="Prossimo esame">
        <h2 className="pct-titolo">Prossimo esame</h2>
        {primo ? (
          <>
            <p className="pct-enorme">{giorniFra(oggi, primo.date)} <small className="pct-unita">{giorniFra(oggi, primo.date) === 1 ? "giorno" : "giorni"}</small></p>
            <p className="pct-nota"><b>{primo.subject}</b> · {dataBreve(primo.date)}{primo.time ? `, ${primo.time}` : ""}{primo.room ? ` · aula ${primo.room}` : ""}</p>
            {argomenti.length > 0 && <><span className="pct-barra"><i style={{ width: `${(fatti / argomenti.length) * 100}%` }} /></span><p className="pct-nota">{fatti} di {argomenti.length} argomenti pronti</p></>}
          </>
        ) : <p className="pct-nota">Nessun esame in programma.</p>}
        <div className="pct-azioni">
          <button type="button" className="pct-primario" onClick={() => vai("studio")}>Studia adesso</button>
          <button type="button" onClick={() => vai("esami")}>Tutti gli esami</button>
        </div>
      </section>

      <section className="pct pct-7" aria-label="Esami in arrivo">
        <button type="button" className="pct-testa" onClick={() => vai("esami")}><h2 className="pct-titolo">In arrivo</h2><span>Gestisci ›</span></button>
        {esami.length > 1 ? (
          <ul className="pct-righe">
            {esami.slice(1, 6).map((e) => <li key={e.id || e.subject + e.date}><span>{e.subject}<small>{dataBreve(e.date)}</small></span><b>{giorniFra(oggi, e.date) === 0 ? "oggi" : giorniFra(oggi, e.date) === 1 ? "domani" : `tra ${giorniFra(oggi, e.date)} giorni`}</b></li>)}
          </ul>
        ) : <div className="pct-vuoto"><p>{primo ? "Dopo questo non c'è altro in calendario." : "Aggiungi un esame per vedere il conto alla rovescia."}</p><button type="button" onClick={() => vai("esami")}>Aggiungi un esame</button></div>}
      </section>

      <section className="pct pct-4" aria-label="Lezioni di oggi">
        <button type="button" className="pct-testa" onClick={() => vai("orario")}><h2 className="pct-titolo">Lezioni di oggi</h2><span>Orario ›</span></button>
        {lezioni.length ? (
          <ul className="pct-righe">{lezioni.map((c) => <li key={c.id || c.subject + c.start}><span>{c.subject}<small>{c.room ? `aula ${c.room}` : ""}</small></span><b>{c.start}–{c.end}</b></li>)}</ul>
        ) : <div className="pct-vuoto"><p>Oggi niente lezioni.</p></div>}
      </section>

      <section className="pct pct-4" aria-label="Da studiare oggi">
        <button type="button" className="pct-testa" onClick={() => vai("piano")}><h2 className="pct-titolo">Da studiare oggi</h2><span>Piano ›</span></button>
        {studio.length ? (
          <ul className="pct-righe">{studio.slice(0, 5).map((riga, i) => { const [materia, ...resto] = riga.split(": "); return <li key={i}><span>{materia}<small>{resto.join(": ")}</small></span></li>; })}</ul>
        ) : <div className="pct-vuoto"><p>{attivo ? "Per oggi il piano non prevede niente." : "Un piano di studio ti dice cosa fare ogni giorno."}</p>{!attivo && <button type="button" onClick={() => vai("piano")}>Crea il piano</button>}</div>}
      </section>

      <section className="pct pct-4" aria-label="Ripasso">
        <button type="button" className="pct-testa" onClick={() => vai("studio")}><h2 className="pct-titolo">Ripasso</h2><span>Ripassa ›</span></button>
        <p className="pct-grande">{carte.oggi} <small>{carte.oggi === 1 ? "carta oggi" : "carte oggi"}</small></p>
        <p className="pct-nota">{carte.domani} domani · {carte.totale} in tutto</p>
      </section>
    </div>
  );
}
