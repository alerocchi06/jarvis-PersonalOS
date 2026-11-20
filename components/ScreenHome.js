"use client";

import { useEffect, useRef, useState } from "react";
import { reazioniCasa } from "@/lib/casaReazioni";
import CardCalendario from "./CardCalendario";
import CardDailyPlanner from "./CardDailyPlanner";
import CardSport from "./CardSport";
import CardAbitudini from "./CardAbitudini";
import CardF1 from "./CardF1";
import dynamic from "next/dynamic";
import HomeRiquadri from "./HomeRiquadri";
import MiniTask from "./MiniTask";
import HomeMercati from "./HomeMercati";
import { useHomeDati } from "@/lib/useHomeDati";
import { getCurrentHour, getTodayKey } from "@/lib/date";
import { faseDelGiorno, prossimoPastoDaFare } from "@/lib/homeFase";
import { weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { vaiAlCibo } from "@/lib/vaiAlCibo";

// La casa si scarica a parte (disegno e movimento pesano): intanto un segnaposto della stessa misura, senza salti di pagina.
const CasaPixel = dynamic(() => import("./CasaPixel"), { ssr: false, loading: () => <div className="casa casa-attesa" aria-hidden="true" /> });
import { readHiddenCards } from "@/lib/hiddenCards";
import { haFunzione } from "@/lib/app";
import { useTelefono } from "@/lib/useTelefono";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

// La Home, rifatta da capo (6 nov 2026): in cima quattro riquadri grandi (impegno, task, studio, corpo),
// al centro la casa pixel con i personaggini che vivono (si tocca una stanza per parlare con quell'agente),
// sotto le schede del giorno (il saluto, il focus, la striscia e l'acqua stanno ora in cima, nei riquadri). Niente più anello 3D né capitoli a tutta altezza: la casa è
// la scena, e pesa molto meno (il pacchetto three.js non si scarica più qui).
export default function ScreenHome({ active, onOpenTask, onChangeScreen }) {
  // Sport/F1 nascoste per un periodo (vedi lib/hiddenCards.js, gestite da Impostazioni), rilette al cambio.
  const [hiddenCards, setHiddenCards] = useState([]);
  useEffect(() => {
    setHiddenCards(readHiddenCards());
    function onChange() { setHiddenCards(readHiddenCards()); }
    window.addEventListener("jarvis:hidden-cards", onChange);
    return () => window.removeEventListener("jarvis:hidden-cards", onChange);
  }, []);

  const tel = useTelefono();
  // sul telefono le ultime tre schede (Abitudini, Sport, F1) sono tre tasti: se ne apre una alla volta, e si monta solo allora
  const [aperta, setAperta] = useState(null);
  useBodyScrollLock(!!(tel && aperta));
  const dati = useHomeDati(active);
  // sulle stanze, un'etichetta con il numero che conta (solo dove non c'è privacy da proteggere)
  const badge = {};
  if (dati.ok) {
    if (dati.daFare.length) badge.pianificatore = `${dati.daFare.length} da fare`;
    if (dati.carte) badge.universita = `${dati.carte} carte`;
    if (dati.sum?.habitsTotal) badge.salute = `${dati.sum.habitsDone}/${dati.sum.habitsTotal}`;
    // la cucina dice qual è il prossimo pasto della dieta ancora da segnare (stessa regola della Home e del Cibo)
    const pasto = prossimoPastoDaFare(faseDelGiorno(getCurrentHour()), { dieta: dati.dieta, gym: dati.gym, giornoSettimana: weekdayKeyFromDateKey(getTodayKey()), pasti: dati.pasti });
    if (pasto) badge.cucina = pasto.nome;   // sulla cucina "Pranzo" basta: significa che è il pasto in programma
  }
  // La casa festeggia quello che fai: task chiuso, pasto segnato, abitudine fatta (un attimo di "festa" del personaggio giusto).
  const [festa, setFesta] = useState({});
  const fotoRef = useRef(null);
  const taskFatti = dati.taskFatti, nPasti = (dati.pasti || []).length, abitFatte = dati.sum?.habitsDone || 0, nAllenam = dati.sum?.workoutsCount || 0;
  const festaTimer = useRef(null);
  useEffect(() => {
    // senza i dati dei pasti e della giornata (una lettura mancata) non si confronta niente: tornare a leggerli non è "aver fatto qualcosa"
    if (!dati.ok || dati.pasti == null || !dati.sum) return;
    const adesso = { taskFatti, pasti: nPasti, abitudiniFatte: abitFatte, allenamenti: nAllenam };
    const chi = reazioniCasa(fotoRef.current, adesso);
    fotoRef.current = adesso;
    if (!chi.length) return;
    setFesta(Object.fromEntries(chi.map((id) => [id, "done"])));
    clearTimeout(festaTimer.current);   // un timer solo: una festa nuova prolunga la vecchia, mai la lascia a metà
    festaTimer.current = setTimeout(() => setFesta({}), 1600);
  }, [dati.ok, dati.pasti, dati.sum, taskFatti, nPasti, abitFatte, nAllenam]);
  useEffect(() => () => clearTimeout(festaTimer.current), []);
  // toccare la cucina apre il Cibo
  const apriCibo = () => vaiAlCibo(onChangeScreen);

  // Toccare una stanza apre la Modalità Jarvis già rivolta a quell'agente.
  const apriConAgente = (id) => window.dispatchEvent(new CustomEvent("jarvis:open-mode", { detail: { agente: id || null } }));

  return (
    <section id="screen-home" className={`screen${active ? " active" : ""}`}>
      {haFunzione("miniTask") && <MiniTask />}
      <HomeRiquadri dati={dati} onChangeScreen={onChangeScreen} />
      {haFunzione("mercatiHome") && <HomeMercati active={active} onChangeScreen={onChangeScreen} />}

      <div className="home-casa">
        <div className="jm-stage casa home-casa-scena">
          <CasaPixel paused={!active} agentState={festa} onPick={apriConAgente} badges={badge} azioniLuoghi={{ cucina: { label: "Apri il Cibo", onClick: apriCibo } }} />
        </div>
        <p className="home-casa-nota">La tua casa: tocca una stanza per parlare con chi ci lavora, o la cucina per il Cibo.</p>
      </div>

      <div className="grid home-sotto">
        <CardDailyPlanner active={active} onOpenTask={onOpenTask} />
        <CardCalendario active={active} />
        {tel ? (
          <div className="home-tasti-schede">
            <div className="home-tasti-riga" role="group" aria-label="Altre schede">
              {[["abitudini", "Abitudini"], ["sport", "Sport"], ["f1", "F1"]].filter(([id]) => (id === "sport" ? !hiddenCards.includes("sport") : id === "f1" ? haFunzione("f1") && !hiddenCards.includes("f1") : true)).map(([id, nome]) => (
                <button key={id} type="button" className="home-tasto-scheda" onClick={() => setAperta(id)}>{nome}<span aria-hidden="true"> ›</span></button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <CardAbitudini active={active} />
            {!hiddenCards.includes("sport") && <CardSport active={active} />}
            {haFunzione("f1") && !hiddenCards.includes("f1") && <CardF1 active={active} />}
          </>
        )}
      </div>
      {tel && aperta && (
        <div className="home-foglio" role="dialog" aria-modal="true" aria-label={aperta} onClick={() => setAperta(null)}>
          <div className="home-foglio-corpo" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="home-foglio-chiudi" onClick={() => setAperta(null)} aria-label="Chiudi">✕</button>
            {aperta === "abitudini" && <CardAbitudini active={active} />}
            {aperta === "sport" && <CardSport active={active} />}
            {aperta === "f1" && <CardF1 active={active} />}
          </div>
        </div>
      )}
    </section>
  );
}
