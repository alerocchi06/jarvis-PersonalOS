"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { IconSettings, IconHeart, IconEye, IconEyeOff, IconSearch, IconHome, IconList, IconPulse, IconClipboardCheck, IconBook, IconTarget, IconSparkles, IconBell, IconNews, IconFork, IconSun, IconWallet, IconChecklist, IconCap, IconCalendar } from "./icons";
import dynamic from "next/dynamic";
import FoglioProfilo from "./FoglioProfilo";
import FacciaJarvis from "./FacciaJarvis";
const PaletteComandi = dynamic(() => import("./PaletteComandi"), { ssr: false });
import { AGENT_LIST } from "@/lib/agents";
import { FUORI_BARRA } from "@/lib/scorciatoie";
import Personaggino from "./Personaggino";
import { useAutoRefresh, TASKS_DUE_EVENT } from "@/lib/useAutoRefresh";
import { useIsMobile } from "@/lib/useIsMobile";
import { useTabScelta, TAB_DI_SERIE } from "@/lib/tabScelta";
import { cachedFetch, clearLogoutCache } from "@/lib/fetchCache";
import { getPrivacyMode, setPrivacyMode, initPrivacyMode } from "@/lib/privacyMode";
import { useWeather } from "@/lib/useWeather";
import Ico from "./Ico";
import { APP, haFunzione, pcJarvis } from "@/lib/app";

// i colori delle iconcine della barra laterale del computer (come Promemoria e Note sul Mac)
// parole in più per trovare una sezione dalla palette dei comandi ("finanze" trova Soldi, "esami" trova Università)
const CHIAVI_SEZIONE = { home: "oggi giornata", crm: "task da fare crm", finanze: "soldi finanze spese patrimonio", corpo: "salute cibo dieta sonno peso", universita: "uni esami studio", incarichi: "lavori", notifiche: "avvisi", agenti: "ai aiutanti", news: "notizie", review: "settimana revisione" };
const COLORE_SEZIONE = { home: "#e8622f", crm: "#3b6fd6", universita: "#8a5cd1", finanze: "#248a3d", vita: "#d70015" };
const CHI_SEZIONE = { crm: "pianificatore", cibo: "cuoco", corpo: "salute", finanze: "finanze", universita: "universita" };
const TUTTE_LE_SCHERMATE = [
  { id: "home", label: "Oggi", Icon: IconHome, Icon2: IconSun },   // Icon2: l'icona della nuova struttura (struttura2), come nel prototipo
  { id: "corpo", label: "Corpo", Icon: IconHeart },
  { id: "cibo", label: "Cibo", Icon: IconFork, funzione: "struttura2" },   // nuova struttura (5 dic 2026): il Cibo ha la sua scheda
  { id: "finanze", label: "Soldi", Icon: IconPulse, Icon2: IconWallet },
  { id: "crm", label: "Task", Icon: IconList, Icon2: IconChecklist },
  { id: "universita", label: "Università", corta: "Uni", Icon: IconBook, Icon2: IconCap, desktopOnly: true, funzione: "universita" },
  { id: "incarichi", label: "Incarichi", Icon: IconTarget, desktopOnly: true, funzione: "incarichi" },
  { id: "news", label: "News", Icon: IconNews, desktopOnly: true, funzione: "news" },
  { id: "notifiche", label: "Notifiche", Icon: IconBell, desktopOnly: true, funzione: "notifiche" },
  { id: "agenti", label: "Agenti", Icon: IconSparkles, desktopOnly: true, funzione: "agenti" },
  { id: "review", label: "Review", Icon: IconClipboardCheck, desktopOnly: true },
  { id: "altro", label: "Altro", Icon: IconSettings, mobileOnly: true },
];
// Le schermate che questa app ha (lib/app.js): chi non ha una funzione non vede la sua schermata.
export const SCREENS = TUTTE_LE_SCHERMATE.filter((s) => !s.funzione || haFunzione(s.funzione));
// Le voci della barra laterale del computer, in ordine: le usano la barra e le scorciatoie 1…9 (app/page.js). Su Jarvis Agenti e
// Review non ci sono più (6 dic 2026, "là sono inutili"): si aprono dai comandi (K), da Task e dalla Modalità Jarvis.
export const vociBarraPc = () => SCREENS.filter((s) => !s.mobileOnly && (!s.funzione || haFunzione(s.funzione)) && !(APP.id === "jarvis" && FUORI_BARRA.includes(s.id)));

const TYPE_ICON_NAME = { task: "check", memoria: "note", spesa: "receipt", debito: "handshake", obiettivo: "target", appuntamento: "calendar" };

const TYPE_ICON = {
  task: "✓",
  memoria: "💭",
  spesa: "€",
  debito: "🤝",
  obiettivo: "🎯",
  appuntamento: "📅",
};

// La parola cercata evidenziata dentro ogni risultato (senza distinzione
// di maiuscole): si capisce a colpo d'occhio perché quella riga è lì.
function highlight(text, query) {
  const q = query.trim();
  if (!q || !text) return text;
  const parts = String(text).split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i"));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? <mark className="search-mark" key={i}>{part}</mark> : part
  );
}

export default function TopBar({ activeScreen, onChangeScreen, onOpenTask }) {
  const tabScelta = useTabScelta();
  const isMobile = useIsMobile();
  const [foglioAperto, setFoglioAperto] = useState(false);
  // true quando il titolo grande della schermata attiva è uscito dallo schermo (lo guarda un IntersectionObserver)
  const [titoloPiccolo, setTitoloPiccolo] = useState(false);
  useEffect(() => {
    setTitoloPiccolo(false);
    if (!haFunzione("titoli") || isMobile !== true) return undefined;
    if (typeof IntersectionObserver === "undefined") return undefined;
    let osservatore = null;
    let t = null;
    // la schermata si monta (e si carica) un po' dopo il cambio: si riprova ogni 100 ms per 3 secondi a cercare il suo titolo
    let tentativi = 0;
    const cerca = () => {
      const el = document.querySelector(`#screen-${activeScreen}.active .titolo-grande`);
      if (!el) { if (++tentativi < 30) t = setTimeout(cerca, 100); return; }
      const barra = document.getElementById("topbar")?.offsetHeight || 52;
      osservatore = new IntersectionObserver(([e]) => setTitoloPiccolo(!e.isIntersecting && e.boundingClientRect.top < barra), { rootMargin: `-${barra}px 0px 0px 0px` });
      osservatore.observe(el);
    };
    t = setTimeout(cerca, 50);
    return () => { clearTimeout(t); osservatore?.disconnect(); };
  }, [activeScreen, isMobile]);
  const [query, setQuery] = useState("");
  // Pallino sulla scheda Task: quanti sono da fare oggi o in ritardo
  // (vedi TASKS_DUE_EVENT in lib/useAutoRefresh.js).
  const [tasksDue, setTasksDue] = useState(0);
  useEffect(() => {
    function onDue(e) {
      // Una risposta lenta della Home non deve sovrascrivere la bacheca aperta.
      if (activeScreen === "crm" && e.detail?.origine !== "crm") return;
      setTasksDue(e.detail?.count || 0);
    }
    window.addEventListener(TASKS_DUE_EVENT, onDue);
    return () => window.removeEventListener(TASKS_DUE_EVENT, onDue);
  }, [activeScreen]);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  // "Cerca per significato" (lib/semantica.js): parte solo se premi il pulsante — calcola dei vettori con un modello,
  // quindi non può partire da solo mentre scrivi. { stato: "", "lavoro" | "fatto" | "errore", testo }
  const [sem, setSem] = useState({ stato: "", testo: "" });
  // Aspetto Nuovo, telefono: la ricerca è una lente nella barra che apre
  // il campo solo quando serve, invece di una riga intera sempre occupata.
  const [searchOpen, setSearchOpen] = useState(false);
  const [userName, setUserName] = useState("");
  const [city, setCity] = useState("");
  const boxRef = useRef(null);
  const debounceRef = useRef(null);
  const queryRef = useRef("");

  // Modalità silenziosa (item 69): letta dal localStorage e applicata
  // subito al body — vedi lib/privacyMode.js.
  const [privacyOn, setPrivacyOn] = useState(false);
  useEffect(() => {
    initPrivacyMode();
    setPrivacyOn(getPrivacyMode());
  }, []);
  function togglePrivacy() {
    const next = !privacyOn;
    setPrivacyOn(next);
    setPrivacyMode(next);
  }

  // La topbar è sempre in vista, qualunque sia la schermata attiva — il
  // nome vero, non un segnaposto fisso che non cambierebbe mai da
  // un'installazione all'altra di questa stessa base di codice.
  // Il nome cambia una volta ogni mai: una lettura all'apertura e poi
  // ogni mezz'ora bastano (la Home lo rilegge comunque ogni 90 secondi
  // per la striscia, e quella chiamata è condivisa quando coincide).
  useAutoRefresh(() => {
    cachedFetch("/api/profile?light=1")
      .then((d) => {
        setUserName(d.profile?.name || "");
        setCity(d.profile?.city || "");
      })
      .catch(() => {});
  }, 30 * 60 * 1000);

  // Un'icona meteo sola, sempre in vista (item 65) — non solo in Home:
  // stessa fonte diretta dal browser (Open-Meteo, mai il nostro server),
  // stessa cache di mezz'ora in localStorage già usata da CardWelcome —
  // le due letture condividono la stessa chiave, zero costo in più.
  const weather = useWeather(city);

  const initials = userName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Un filtro per sottostringa sulle stesse letture usate altrove (vedi
  // app/api/search) — niente IA, quindi può partire da solo mentre scrivi,
  // non viola la regola "niente modello al caricamento".
  useEffect(() => {
    queryRef.current = query;
    setSem({ stato: "", testo: "" });
    clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(() => {
      const q = query.trim();
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((d) => {
          // Il debounce annulla solo il timer, non una fetch già partita:
          // una risposta arrivata in ritardo per una query precedente non
          // deve sovrascrivere i risultati di quella digitata dopo —
          // confronto con il valore live (ref), non quello chiuso qui
          // dentro che sarebbe comunque sempre uguale a q.
          if (queryRef.current.trim() === q) setResults(d.results || []);
        })
        .catch(() => {});
    }, 350);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  useEffect(() => {
    function onClickOutside(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Frecce su/giù per scorrere i risultati, Invio per aprire quello
  // scelto, Esc per chiudere — senza toccare il mouse. L'indice si azzera
  // a ogni nuova ricerca (sotto).
  // la palette dei comandi sul computer (components/PaletteComandi.js): ⌘K o un clic sulla ricerca
  const [paletteAperta, setPaletteAperta] = useState(false);
  useEffect(() => {
    const apri = () => setPaletteAperta(true);
    window.addEventListener("jarvis:palette", apri);
    return () => window.removeEventListener("jarvis:palette", apri);
  }, []);
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => { setActiveIndex(0); }, [query]);
  function handleSearchKeyDown(e) {
    if (e.key === "Escape") { setOpen(false); e.currentTarget.blur(); return; }
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      handleResultClick(results[Math.min(activeIndex, results.length - 1)]);
    }
  }

  async function cercaPerSignificato() {
    const q = query.trim();
    if (q.length < 3 || sem.stato === "lavoro") return;
    setSem({ stato: "lavoro", testo: "Preparo la ricerca…" });
    try {
      const chiama = async (corpo) => {
        const res = await fetch("/api/search/significato", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || "ricerca non riuscita");
        return d;
      };
      // prima si completa l'indice (a lotti: la prima volta può servire qualche giro), poi si cerca
      for (let giro = 0; giro < 30; giro++) {
        const d = await chiama({ azione: "indice" });
        if (!d.mancanti) break;
        setSem({ stato: "lavoro", testo: `Preparo la ricerca… ancora ${d.mancanti} elementi` });
      }
      const d = await chiama({ q });
      if (queryRef.current.trim() !== q) return;
      setResults(d.results || []);
      setSem({ stato: "fatto", testo: (d.results || []).length ? "Risultati per significato" : "Niente di abbastanza vicino, nemmeno per significato" });
    } catch (e) {
      setSem({ stato: "errore", testo: e.message });
    }
  }

  function handleResultClick(r) {
    if (r.type === "task" && onOpenTask) {
      onOpenTask(r.taskId);
    } else {
      onChangeScreen(r.screen);
    }
    setOpen(false);
    setQuery("");
    setSearchOpen(false);
  }

  // La barra del telefono: Oggi, Corpo, [terzo posto scelto dall'utente, di serie Soldi], Task, Altro (lib/tabScelta.js).
  // Chi non è nella barra si trova in Altro, e lì la scheda Altro resta accesa.
  // Il titolo piccolo nella barra (5 dic 2026, struttura in stile Apple): sul telefono, quando il titolo grande della schermata
  // (TitoloGrande.js) esce scorrendo, il suo nome compare al centro della barra, come la barra di navigazione di iOS.
  const titoliGrandi = haFunzione("titoli") && isMobile === true;
  const nomeSchermata = haFunzione("struttura2") && (activeScreen === "cibo" || activeScreen === "corpo") ? "Vita" : TUTTE_LE_SCHERMATE.find((s) => s.id === activeScreen)?.label || "";
  const visibili = SCREENS.filter(s => !s.funzione || haFunzione(s.funzione));
  const terzo = visibili.find((s) => s.id === tabScelta) || SCREENS.find((s) => s.id === TAB_DI_SERIE);
  // nuova struttura (struttura2, 5 dic 2026): Oggi · Task · Cibo · Soldi · Corpo; il resto sta nel foglio del profilo (FoglioProfilo.js)
  const struttura2 = haFunzione("struttura2");
  // (6 dic 2026, scelta dell'utente sul brainstorming: "la terza proposta di Gemini") Oggi · Task · Uni · Soldi · Vita. Uni è Università;
  // Vita non è una schermata: è Cibo + Corpo, con la scelta Alimentazione / Salute in cima (VitaScelta.js); si apre sull'ultima usata.
  const VITA = { id: "vita", label: "Vita", Icon: IconHeart };
  const barra = struttura2
    ? ["home", "crm", "universita", "finanze", "vita"].map((id) => (id === "vita" ? VITA : visibili.find((s) => s.id === id))).filter(Boolean)
    : SCREENS.filter((s) => !s.desktopOnly).map((s) => (s.id === TAB_DI_SERIE ? terzo : s)).filter(Boolean);
  const conFoglio = struttura2 && isMobile === true;
  // (6 dic 2026, "con la stessa logica e stile ricrea completamente la versione pc") sul computer la barra in basso diventa la barra
  // laterale, come iPad e Mac: le stesse cinque voci (Vita con le sue due metà sotto), la ricerca in cima, il profilo in fondo (apre lo
  // stesso foglio del telefono); in alto a destra della pagina gli stessi tasti del telefono (✦; su Oggi anche Calendario e Notifiche).
  const pc2 = struttura2 && isMobile === false;
  async function esci() {
    clearLogoutCache();
    await fetch("/api/auth/logout", { method: "POST" });
    try { navigator.serviceWorker?.controller?.postMessage({ tipo: "pulisci" }); } catch {}
    window.location.href = "/login";
  }
  function toccaScheda(id) {
    // Vita apre l'ultima metà usata (Alimentazione = cibo, Salute = corpo); già aperta, si comporta come le altre
    const dest = id === "vita" ? (activeScreen === "cibo" || activeScreen === "corpo" ? activeScreen : (() => { try { return localStorage.getItem("jarvis:vita") === "corpo" ? "corpo" : "cibo"; } catch { return "cibo"; } })()) : id;
    // Toccare la scheda già aperta riporta in cima, come nelle app native.
    if (activeScreen === dest) { window.scrollTo({ top: 0, behavior: "smooth" }); window.dispatchEvent(new CustomEvent("jarvis:ritocca", { detail: dest })); }
    else onChangeScreen(dest);
  }
  const schedaAttiva = (id) => activeScreen === id || (id === "vita" && (activeScreen === "cibo" || activeScreen === "corpo")) || (struttura2 && id === "home" && activeScreen === "notifiche") || (struttura2 && id === "universita" && activeScreen === "review");
  const nellAltro = ["universita", "incarichi", "agenti", "review", "settings", "news", "notifiche", TAB_DI_SERIE].filter((id) => !barra.some((s) => s.id === id));

  return (
    <>
    <div id="topbar" className={`${activeScreen === "home" ? "topbar-minimal" : ""}${searchOpen ? " search-open" : ""}${pc2 ? " pc2" : ""}`}>
      {titoliGrandi ? (
        <div className={`brand brand-titolo${titoloPiccolo ? " visibile" : ""}`} aria-hidden="true">{nomeSchermata}</div>
      ) : pc2 ? (
        <div className="brand pc3-brand"><FacciaJarvis piccola />{APP.nome}</div>
      ) : (
      <div className="brand">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
        {APP.nome}
      </div>
      )}
      {pc2 ? (
        <nav id="screen-nav" className="pc2-nav" aria-label="Sezioni">
          {barra.map((s) => {
            const I = s.Icon2 || s.Icon;
            const attiva = schedaAttiva(s.id);
            return (
              <Fragment key={s.id}>
                <button type="button" className={attiva ? "active" : ""} onClick={() => toccaScheda(s.id)} aria-current={attiva ? "page" : undefined}>
                  <span className="pc3-ico" style={{ background: COLORE_SEZIONE[s.id] }} aria-hidden="true"><I /></span>
                  <span className="pc3-voce">{s.corta || s.label}</span>
                  {s.id === "crm" && tasksDue > 0 && <span className="nav-badge">{tasksDue > 9 ? "9+" : tasksDue}</span>}
                </button>
                {s.id === "vita" && (
                  <div className="pc2-sotto" role="group" aria-label="Le due metà di Vita">
                    {[["cibo", "Alimentazione"], ["corpo", "Salute"]].map(([id, nome]) => (
                      <button key={id} type="button" className={activeScreen === id ? "active" : ""} onClick={() => { try { localStorage.setItem("jarvis:vita", id); } catch {} if (activeScreen !== id) onChangeScreen(id); }}>{nome}</button>
                    ))}
                  </div>
                )}
              </Fragment>
            );
          })}
        </nav>
      ) : (
      <nav id="screen-nav">
        {(isMobile === false ? vociBarraPc() : SCREENS.filter((s) => !s.mobileOnly && !s.desktopOnly && (!s.funzione || haFunzione(s.funzione)))).map((s, i) => (
          <button
            key={s.id}
            className={activeScreen === s.id ? "active" : ""}
            onClick={() => onChangeScreen(s.id)}
            title={i < 9 ? `Tasto ${i + 1}` : undefined}
          >
            {(() => { const I = ((haFunzione("struttura2") || pcJarvis()) && s.Icon2) || s.Icon; return <I className="nav-icon" aria-hidden="true" />; })()}
            {s.label}
            {s.id === "crm" && tasksDue > 0 && <span className="nav-badge">{tasksDue > 9 ? "9+" : tasksDue}</span>}
            {i < 9 && <kbd className="nav-kbd" aria-hidden="true">{i + 1}</kbd>}
          </button>
        ))}
      </nav>
      )}
      <div className="search-box" ref={boxRef}>
        <IconSearch className="search-icon" />
        <input
          id="topbar-search-input"
          type="text"
          aria-label="Cerca ovunque"
          placeholder={isMobile ? "Cerca ovunque…" : "Cerca o fai…  (K)"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={(e) => { if (isMobile === false) { setPaletteAperta(true); e.currentTarget.blur(); } else setOpen(true); }}
          onKeyDown={handleSearchKeyDown}
          autoComplete="off"
        />
        {open && query.trim().length >= 2 && (
          <div className="search-results">
            {results.length === 0 && <div className="search-empty">Nessun risultato</div>}
            {sem.stato === "fatto" && results.length > 0 && <div className="search-sem-nota">{sem.testo}</div>}
            {results.map((r, i) => (
              <div
                className={`search-result${i === activeIndex ? " active" : ""}`}
                key={i}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => handleResultClick(r)}
              >
                <span className="search-result-icon">{TYPE_ICON_NAME[r.type] ? <Ico name={TYPE_ICON_NAME[r.type]} emoji={TYPE_ICON[r.type]} /> : TYPE_ICON[r.type] || "•"}</span>
                <div className="search-result-text">
                  <span className="search-result-title">{highlight(r.title, query)}</span>
                  {r.subtitle && <span className="search-result-sub">{highlight(r.subtitle, query)}</span>}
                </div>
              </div>
            ))}
            {query.trim().length >= 3 && (
              <div className="search-sem">
                <button type="button" onClick={cercaPerSignificato} disabled={sem.stato === "lavoro"}>{sem.stato === "lavoro" ? "Cerco…" : "Cerca per significato"}</button>
                {sem.testo && sem.stato !== "fatto" && <span className={sem.stato === "errore" ? "search-sem-errore" : ""}>{sem.testo}</span>}
                {sem.stato === "fatto" && results.length === 0 && <span>{sem.testo}</span>}
              </div>
            )}
          </div>
        )}
      </div>
      {pc2 && (
        <button type="button" className="pc2-profilo" onClick={() => setFoglioAperto(true)} aria-haspopup="dialog" aria-label="Profilo, News e Impostazioni">
          <span className="pc2-profilo-avatar" aria-hidden="true">{initials || APP.nome[0]}</span>
          <span className="pc2-profilo-nome"><b>{userName || APP.nome}</b><small>Profilo e impostazioni</small></span>
        </button>
      )}
      <div className="user">
        {weather && (
          <span className="topbar-weather" title={`${weather.label} · ${weather.min}° / ${weather.max}°`}>
            {weather.icon} {weather.temp}°
          </span>
        )}
        <span>{userName}</span>
        <div className="avatar">{initials}</div>
        {/* (6 dic 2026) Calendario e Notifiche: due tasti in alto solo su Oggi (nuova struttura, sul telefono) */}
        {conFoglio && activeScreen === "home" && (
          <>
            <button className="oggi-tasto-alto" aria-label="Calendario e giornata" title="Calendario" type="button" onClick={() => window.dispatchEvent(new Event("jarvis:apri-giornata"))}><IconCalendar /></button>
            {SCREENS.some((x) => x.id === "notifiche") && <button className="oggi-tasto-alto" aria-label="Notifiche" title="Notifiche" type="button" onClick={() => onChangeScreen("notifiche")}><IconBell /></button>}
          </>
        )}
        <button
          className={`search-toggle-btn${searchOpen ? " active" : ""}`}
          aria-label={searchOpen ? "Chiudi la ricerca" : "Cerca"}
          aria-expanded={searchOpen}
          onClick={() => {
            const next = !searchOpen;
            setSearchOpen(next);
            if (next) setTimeout(() => document.getElementById("topbar-search-input")?.focus(), 0);
            else { setOpen(false); setQuery(""); }
          }}
          type="button"
        >
          <IconSearch />
        </button>
        {!conFoglio && <button
          className={`privacy-toggle-btn${privacyOn ? " active" : ""}`}
          aria-label={privacyOn ? "Mostra finanze e salute" : "Nascondi finanze e salute"}
          title={privacyOn ? "Mostra finanze e salute" : "Nascondi finanze e salute"}
          onClick={togglePrivacy}
          type="button"
        >
          {privacyOn ? <IconEyeOff /> : <IconEye />}
        </button>}
        {haFunzione("agenti") && <button
          className="settings-btn jarvis-mode-btn"
          aria-label={`Modalità ${APP.nome}`}
          title={`Modalità ${APP.nome} (⌘J)`}
          onClick={() => window.dispatchEvent(new Event("jarvis:open-mode"))}
          type="button"
        >
          <IconSparkles />
        </button>}
        {conFoglio ? (
          <button className="profilo-btn" aria-label="Profilo e altre sezioni" aria-haspopup="dialog" onClick={() => setFoglioAperto(true)} type="button">{initials || APP.nome[0]}</button>
        ) : <button
          className={`settings-btn${activeScreen === "settings" ? " active" : ""}`}
          aria-label="Impostazioni"
          title="Impostazioni (⌘,)"
          onClick={() => onChangeScreen("settings")}
          type="button"
        >
          <IconSettings />
        </button>}
        <button
          className="logout-btn"
          title="Esci"
          onClick={esci}
        >
          Esci
        </button>
      </div>
    </div>
    {(conFoglio || pc2) && <FoglioProfilo aperto={foglioAperto} onClose={() => setFoglioAperto(false)} onChangeScreen={onChangeScreen} available={visibili.map((x) => x.id)} nome={userName} iniziali={initials} privacyOn={privacyOn} onTogglePrivacy={togglePrivacy} onEsci={pc2 ? esci : null} />}
    {pc2 && (
      <div className="pc2-attrezzi pc3-strumenti" role="toolbar" aria-label="Barra degli strumenti">
        <span className="pc3-titolo">
          {CHI_SEZIONE[activeScreen] && <Personaggino chi={CHI_SEZIONE[activeScreen]} />}
          {nomeSchermata}
        </span>
        <span className="pc3-spazio" />
        {activeScreen === "home" && <button type="button" className="oggi-tasto-alto" aria-label="Calendario e giornata" title="Calendario" onClick={() => window.dispatchEvent(new Event("jarvis:apri-giornata"))}><IconCalendar /></button>}
        {activeScreen === "home" && SCREENS.some((x) => x.id === "notifiche") && <button type="button" className="oggi-tasto-alto" aria-label="Notifiche" title="Notifiche" onClick={() => onChangeScreen("notifiche")}><IconBell /></button>}
        {haFunzione("agenti") && <button type="button" className="oggi-tasto-alto pc2-jarvis" aria-label={`Modalità ${APP.nome}`} title={`Modalità ${APP.nome} (⌘J)`} onClick={() => window.dispatchEvent(new Event("jarvis:open-mode"))}><IconSparkles /></button>}
      </div>
    )}
    <PaletteComandi
      aperta={paletteAperta}
      onChiudi={() => { setPaletteAperta(false); setQuery(""); }}
      query={query}
      setQuery={setQuery}
      risultati={results}
      onRisultato={handleResultClick}
      icona={(r) => (TYPE_ICON_NAME[r.type] ? <Ico name={TYPE_ICON_NAME[r.type]} emoji={TYPE_ICON[r.type]} /> : TYPE_ICON[r.type] || "•")}
      evidenzia={highlight}
      sem={sem}
      onSignificato={cercaPerSignificato}
      comandi={paletteAperta ? [
        ...SCREENS.filter((x) => !x.mobileOnly && x.id !== "altro" && (!x.funzione || haFunzione(x.funzione))).map((x) => ({ id: `vai-${x.id}`, gruppo: "Vai a", etichetta: x.label, icona: <x.Icon />, hint: "sezione", chiavi: `apri schermata ${CHIAVI_SEZIONE[x.id] || ""}`, esegui: () => onChangeScreen(x.id) })),
        { id: "n-task", gruppo: "Azioni", etichetta: "Nuovo task", icona: "✓", hint: "scrivilo e invia", chiavi: "aggiungi da fare", esegui: () => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: "Da fare: " } })) },
        { id: "n-app", gruppo: "Azioni", etichetta: "Nuovo appuntamento", icona: "📅", hint: "scrivilo e invia", chiavi: "calendario evento", esegui: () => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: "Appuntamento domani alle " } })) },
        { id: "n-spesa", gruppo: "Azioni", etichetta: "Segna una spesa", icona: "€", hint: "scrivi quanto", chiavi: "soldi pagato", esegui: () => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: "Ho speso " } })) },
        { id: "n-pasto", gruppo: "Azioni", etichetta: "Segna un pasto", icona: "🍽", hint: "scrivi cosa", chiavi: "cibo mangiato calorie", esegui: () => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: "Ho mangiato " } })) },
        { id: "privacy", gruppo: "Azioni", etichetta: privacyOn ? "Mostra soldi e salute" : "Nascondi soldi e salute", icona: privacyOn ? "👁" : "🙈", hint: "privacy", chiavi: "occhio sfoca", esegui: togglePrivacy },
        { id: "impostazioni", gruppo: "Azioni", etichetta: "Impostazioni", icona: "⚙", hint: "tasto ,", chiavi: "preferenze", esegui: () => onChangeScreen("settings") },
        ...(haFunzione("agenti") ? AGENT_LIST.filter((a) => a.id !== "operativo" && (a.id !== "universita" || haFunzione("universita"))).map((a) => ({ id: `ag-${a.id}`, gruppo: "Chiedi a un agente", etichetta: `Chiedi a ${a.nome}`, icona: a.icona, hint: "pannello a destra", chiavi: String(a.descrizione || ""), esegui: () => window.dispatchEvent(new CustomEvent("jarvis:open-mode", { detail: { agente: a.id } })) })) : []),
      ] : []}
    />
    <nav className="app-tabbar">
      {barra.map((s) => (
        <button
          key={s.id}
          className={schedaAttiva(s.id) || (s.id === "altro" && nellAltro.includes(activeScreen)) ? "active" : ""}
          onClick={() => toccaScheda(s.id)}
          type="button"
        >
          <span className="tab-icon-wrap">
            {(() => { const I = ((struttura2 || pcJarvis()) && s.Icon2) || s.Icon; return <I />; })()}
            {s.id === "crm" && tasksDue > 0 && <span className="tab-badge">{tasksDue > 9 ? "9+" : tasksDue}</span>}
          </span>
          <span>{(struttura2 && s.corta) || s.label}</span>
        </button>
      ))}
    </nav>
    </>
  );
}
