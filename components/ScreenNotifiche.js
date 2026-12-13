"use client";

import { useCallback, useEffect, useState } from "react";
import { TIPI_NOTIFICA, schedaDi } from "@/lib/notificaTesto";
import { getTodayKey } from "@/lib/date";
import { cachedFetch } from "@/lib/fetchCache";
import { avvisiAdesso, arrivatiPerGiorno } from "@/lib/avvisiAdesso";
import TitoloGrande from "./TitoloGrande";
import { haFunzione } from "@/lib/app";

// La pagina Notifiche, rifatta il 4 dic 2026 ("così com'è è inutile": era solo un archivio di riassunti della posta, metà dei
// quali dicevano "nessuna email importante"). Ora due parti:
//  (7 dic 2026, "non ho capito a cosa serva": "Adesso" è diventato "Da controllare" con una riga che lo spiega, e lo storico sta chiuso)
//  - ADESSO: le poche cose che contano in questo momento (lib/avvisiAdesso.js): prossimo impegno, biglietto di oggi, esami vicini,
//    task in ritardo, mail urgenti delle ultime ore. Ogni carta porta dove serve. Nessuna AI, dati che l'app legge già.
//  - ARRIVATI: gli avvisi salvati (ricerche, incarichi, posta, biglietti) divisi per giorno, senza i riassunti vuoti; le schede
//    in alto compaiono solo per i tipi che ci sono davvero. Aprendo la pagina gli avvisi vengono segnati come letti.
const ora = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
};

export default function ScreenNotifiche({ active, onLette, onChangeScreen }) {
  const [dati, setDati] = useState({ notifiche: [], tabella: true, caricato: false });
  const [contesto, setContesto] = useState({ eventi: [], tasks: [], esami: [], collegamenti: [] });
  const [scheda, setScheda] = useState("tutte");
  const [aperta, setAperta] = useState(null);
  const [storico, setStorico] = useState(false);
  const [adesso, setAdesso] = useState(() => Date.now());

  const carica = useCallback(async () => {
    setAdesso(Date.now());
    // il contesto per "Adesso": le stesse letture (in cache) della Home e del calendario, nessuna chiamata in più se sono fresche
    Promise.all([
      cachedFetch("/api/calendar", { ttlMs: 60000 }).catch(() => null),
      cachedFetch("/api/tasks", { ttlMs: 60000 }).catch(() => null),
      cachedFetch("/api/profile", { ttlMs: 5 * 60000 }).catch(() => null),
      cachedFetch("/api/stato-collegamenti", { ttlMs: 10 * 60000 }).catch(() => null),
    ]).then(([cal, tasks, prof, stato]) => setContesto({
      collegamenti: stato?.voci || [],
      eventi: cal?.events || [],
      tasks: Array.isArray(tasks) ? tasks : tasks?.tasks || [],
      esami: prof?.profile?.university?.exams || [],
    }));
    try {
      const res = await fetch("/api/notifiche", { cache: "no-store" });
      if (!res.ok) throw new Error("lettura fallita");
      const d = await res.json();
      setDati({ notifiche: Array.isArray(d.notifiche) ? d.notifiche : [], tabella: d.tabella !== false, caricato: true });
      if ((d.daLeggere || 0) > 0) {
        // aprendo la pagina le segna lette; il pallino in alto si aggiorna solo se il server conferma
        fetch("/api/notifiche", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
          .then((r) => { if (r.ok) onLette?.(); })
          .catch(() => {});
      }
    } catch {
      setDati((x) => ({ ...x, caricato: true }));
    }
  }, [onLette]);

  useEffect(() => { if (active) carica(); }, [active, carica]);
  // "tra 40 min" resta giusto se la pagina resta aperta
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setAdesso(Date.now()), 60000);
    return () => clearInterval(id);
  }, [active]);

  const oggi = getTodayKey();
  const carte = avvisiAdesso({ ...contesto, notifiche: dati.notifiche, adesso, oggi });
  const presenti = new Set(dati.notifiche.map((n) => schedaDi(n.tipo)));
  const schede = [{ id: "tutte", etichetta: "Tutto" }, ...TIPI_NOTIFICA.filter((t) => presenti.has(t.id))];
  const giorni = arrivatiPerGiorno(dati.notifiche.filter((n) => scheda === "tutte" || schedaDi(n.tipo) === scheda), oggi);

  function apriCarta(c) {
    if (c.href) { window.location.href = c.href; return; }
    if (c.notifica) { setScheda("tutte"); setStorico(true); setAperta(c.notifica); setTimeout(() => document.getElementById(`notif-${c.notifica}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); return; }
    if (c.schermata) onChangeScreen?.(c.schermata);
  }

  const s2 = haFunzione("struttura2");
  return (
    <section id="screen-notifiche" className={`screen${active ? " active" : ""}${s2 ? " notif2" : ""}`}>
      {/* (6 dic 2026, foto 3 dell'utente) con la nuova struttura Notifiche si apre da Oggi: una riga "‹ Oggi" e niente frase ripetuta */}
      {s2 ? (
        <div className="corpo-pagina-testa">
          <button type="button" className="corpo-indietro" onClick={() => onChangeScreen?.("home")}>‹ Oggi</button>
          <h2 className="corpo-pagina-titolo">Notifiche</h2>
        </div>
      ) : (
        <>
          <TitoloGrande>Notifiche</TitoloGrande>
          <header className="corpo-testa">
            <h1 className="home-frase">{!dati.caricato ? " " : carte.length ? (carte.length === 1 ? "Una cosa per adesso" : `${carte.length} cose per adesso`) : "Tutto tranquillo"}</h1>
          </header>
        </>
      )}
      <div className="grid">
        <div className="card c12 notif notif-adesso" aria-label="Adesso">
          <h2 className="notif-sezione">Da controllare</h2>
          <p className="dim notif-spiega">Le cose che aspettano te adesso: impegni, scadenze, esami, mail urgenti e collegamenti rotti. Tocca una riga per andarci.</p>
          {dati.caricato && carte.length === 0 && <p className="dim notif-vuoto">Tutto a posto: non c&apos;è niente da controllare.</p>}
          <div className="notif-carte">
            {carte.map((c) => (
              <button key={c.id} type="button" className={`notif-carta${c.icona === "🚨" ? " urgente" : ""}`} onClick={() => apriCarta(c)}>
                <span className="notif-carta-icona" aria-hidden="true">{c.icona}</span>
                <span className="notif-carta-testi">
                  <span className="notif-carta-titolo">{c.titolo}</span>
                  {c.dettaglio && <span className="notif-carta-dettaglio">{c.dettaglio}</span>}
                </span>
                <span className="notif-carta-vai" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </div>

        <details className="card c12 notif notif-storico" open={storico} onToggle={(e) => setStorico(e.currentTarget.open)}>
          <summary><span>Messaggi che ti ho mandato</span><small>mail, biglietti, ricerche</small></summary>
          <div className="notif-arrivati-testa">
            {schede.length > 2 && (
              <div className="notif-schede" role="tablist" aria-label="Tipo di avviso">
                {schede.map((s) => (
                  <button key={s.id} type="button" role="tab" aria-selected={scheda === s.id} className={`notif-scheda${scheda === s.id ? " on" : ""}`} onClick={() => setScheda(s.id)}>{s.etichetta}</button>
                ))}
              </div>
            )}
          </div>
          {!dati.tabella && <p className="dim notif-vuoto">Manca ancora la tabella delle notifiche nel database (migrazione 063): gli avvisi arrivano sul telefono ma qui non si salvano.</p>}
          {dati.tabella && dati.caricato && giorni.length === 0 && <p className="dim notif-vuoto">Niente di arrivato. Qui finiscono le mail importanti, i biglietti da controllare, le ricerche finite e gli incarichi pronti.</p>}
          {giorni.map((g) => (
            <div key={g.giorno} className="notif-giorno">
              <h3 className="notif-giorno-titolo">{g.etichetta}</h3>
              <ul className="notif-lista">
                {g.voci.map((n) => {
                  const aperto = aperta === n.id;
                  return (
                    <li key={n.id} id={`notif-${n.id}`} className={`notif-voce tipo-${schedaDi(n.tipo)}${n.tipo === "posta_urgente" ? " urgente" : ""}`}>
                      <button type="button" className="notif-testa" onClick={() => setAperta(aperto ? null : n.id)} aria-expanded={aperto}>
                        <span className="notif-titolo">{n.titolo}</span>
                        <span className="notif-quando dim">{ora(n.creata)}</span>
                      </button>
                      {n.testo && <p className={`notif-testo${aperto ? " aperto" : ""}`}>{n.testo}</p>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </details>
      </div>
    </section>
  );
}
