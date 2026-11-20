"use client";

import { useCallback, useEffect, useState } from "react";
import { TIPI_NOTIFICA, schedaDi } from "@/lib/notificaTesto";
import { getTodayKey, getDateKey } from "@/lib/date";

// La pagina Notifiche (13 nov 2026): qui sta il testo INTERO di ricerche, incarichi e posta; sul telefono arriva solo una riga che
// apre questa pagina. Aprendola, le notifiche vengono segnate come lette (il pallino sparisce).
function quando(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const giorno = getDateKey(d);
  const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  const oggi = getTodayKey();
  const ieri = getDateKey(new Date(Date.now() - 86400000));
  if (giorno === oggi) return `oggi, ${ora}`;
  if (giorno === ieri) return `ieri, ${ora}`;
  return `${new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "short" }).format(d)}, ${ora}`;
}

export default function ScreenNotifiche({ active, onLette }) {
  const [dati, setDati] = useState({ notifiche: [], daLeggere: 0, tabella: true, caricato: false });
  const [scheda, setScheda] = useState("tutte");
  const [aperta, setAperta] = useState(null);

  const carica = useCallback(async () => {
    try {
      const d = await fetch("/api/notifiche", { cache: "no-store" }).then((r) => r.json());
      setDati({ notifiche: d.notifiche || [], daLeggere: d.daLeggere || 0, tabella: d.tabella !== false, caricato: true });
      if ((d.daLeggere || 0) > 0) {
        // aprendo la pagina le segna lette; il pallino in alto si aggiorna
        fetch("/api/notifiche", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then(() => onLette?.()).catch(() => {});
      }
    } catch {
      setDati((x) => ({ ...x, caricato: true }));
    }
  }, [onLette]);

  useEffect(() => { if (active) carica(); }, [active, carica]);

  const lista = dati.notifiche.filter((n) => scheda === "tutte" || schedaDi(n.tipo) === scheda);

  return (
    <section id="screen-notifiche" className={`screen${active ? " active" : ""}`}>
      <header className="corpo-testa">
        <h1 className="home-frase">{!dati.caricato ? " " : dati.notifiche.length ? "Quello che è arrivato" : "Niente di nuovo"}</h1>
      </header>
      <div className="grid">
        <div className="card c12 notif">
          <div className="notif-schede" role="tablist" aria-label="Tipo di notifica">
            {[{ id: "tutte", etichetta: "Tutte" }, ...TIPI_NOTIFICA].map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={scheda === s.id} className={`notif-scheda${scheda === s.id ? " on" : ""}`} onClick={() => setScheda(s.id)}>{s.etichetta}</button>
            ))}
          </div>
          {!dati.tabella && <p className="dim notif-vuoto">Manca ancora la tabella delle notifiche nel database (migrazione 063): le notifiche arrivano sul telefono ma qui non si salvano.</p>}
          {dati.tabella && dati.caricato && lista.length === 0 && <p className="dim notif-vuoto">Niente qui. Le ricerche finite, gli incarichi pronti e le mail importanti compariranno in questa pagina.</p>}
          <ul className="notif-lista">
            {lista.map((n) => {
              const aperto = aperta === n.id;
              return (
                <li key={n.id} className={`notif-voce tipo-${schedaDi(n.tipo)}${n.tipo === "posta_urgente" ? " urgente" : ""}`}>
                  <button type="button" className="notif-testa" onClick={() => setAperta(aperto ? null : n.id)} aria-expanded={aperto}>
                    <span className="notif-titolo">{n.titolo}</span>
                    <span className="notif-quando dim">{quando(n.creata)}</span>
                  </button>
                  {n.testo && <p className={`notif-testo${aperto ? " aperto" : ""}`}>{n.testo}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
