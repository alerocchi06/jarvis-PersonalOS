"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch, clearPersisted } from "@/lib/fetchCache";
import { useIsMobile } from "@/lib/useIsMobile";
import CardAutomazioni from "./CardAutomazioni";
import CardStatoCollegamenti from "./CardStatoCollegamenti";
import CardAltreCaselle from "./CardAltreCaselle";
import { IconBell, IconBolt, IconCalendar, IconDatabase, IconExternalLink, IconEye, IconLink, IconPalette, IconPlug, IconSettings, IconSparkles, IconSun, IconTicket, IconUser } from "./icons";
import { IconUser as CatIconUser, IconBell as CatIconBell, IconPlug as CatIconPlug, IconDatabase as CatIconDatabase } from "./icons";
import InfoButton from "./InfoButton";
import { getPushStatus, subscribeToPush, unsubscribeFromPush } from "@/lib/pushClient";
import { readHiddenCards, isCardHidden, setCardHidden } from "@/lib/hiddenCards";
import CardIncarichi from "./CardIncarichi";
import { APP, haFunzione } from "@/lib/app";
import { avvisaNonSalvato } from "@/lib/avviso";
import { bloccaTocchi } from "@/lib/toccoFantasma";
import { useDueTocchi } from "@/lib/dueTocchi";
import TitoloGrande from "./TitoloGrande";

const SettingsProfilo = dynamic(() => import("./SettingsProfilo"), { ssr: false });
const SettingsAvvisi = dynamic(() => import("./SettingsAvvisi"), { ssr: false });
const SettingsCollegamenti = dynamic(() => import("./SettingsCollegamenti"), { ssr: false });
const SettingsDati = dynamic(() => import("./SettingsDati"), { ssr: false });

// Nome, ruolo, città, focus non avevano nessuna schermata dove
// modificarli — solo il seed iniziale o una scrittura diretta poteva
// cambiarli. Prima cosa vera del centro impostazioni: colmare quel
// buco. Le altre preferenze (abitudini, obiettivo calorie, squadra,
// titoli in borsa) restano dove sono già — dentro le rispettive schede,
// dove hanno senso vederle insieme ai dati che governano — non
// duplicate qui solo per stare tutte insieme.
const BACKUP_KEY = "jarvis:last-backup";
const THEME_KEY = "jarvis:theme";

// Ogni servizio esterno da cui dipende il sito, con il link diretto al
// suo pannello — scritti a mano qui (non letti da .env.local: le chiavi
// vere non devono mai arrivare al browser), aggiornare solo se cambia
// davvero il servizio, non ad ogni chiave ruotata. Pensato per un giorno
// in cui serve ritrovare "dov'era quella cosa" senza doverlo chiedere.
const EXTERNAL_LINKS = [
  { name: "Supabase", desc: "Il database — tutti i tuoi dati (task, spese, salute, memoria, tutto il resto)", url: "https://supabase.com/dashboard/project/lppkhpvzxkllbugdskmc" },
  { name: "Vercel", desc: "Dove gira il sito — deploy, dominio, variabili d'ambiente, i cron", url: "https://vercel.com/il-tuo-team/jarvis" },
  { name: "Anthropic Console", desc: `La chiave con cui ${APP.nome} capisce quello che scrivi o dici`, url: "https://console.anthropic.com" },
  { name: "OpenAI Platform", desc: "Trascrive le note vocali dettate al bot Telegram", url: "https://platform.openai.com/api-keys" },
  { name: "ElevenLabs", desc: "La voce che ti risponde — piano gratuito, tetto a 9.000 caratteri/mese", url: "https://elevenlabs.io/app/settings/api-keys" },
  { name: "Telegram BotFather", desc: "Gestisce il bot Telegram — token, nome, comandi", url: "https://t.me/BotFather" },
  { name: "Google Cloud Console", desc: "L'accesso a Gmail per gli avvisi biglietti", url: "https://console.cloud.google.com" },
  { name: "Twelve Data", desc: "I prezzi in tempo reale di Finanze → Mercati", url: "https://twelvedata.com/account/api-keys" },
  { name: "Password per app di Google", desc: "La password usata per mandare email (promemoria, conferme)", url: "https://myaccount.google.com/apppasswords" },
];

const CATEGORY_LABELS = {
  profilo: "Profilo e aspetto",
  avvisi: "Notifiche e promemoria",
  collegamenti: "Collegamenti",
  dati: "Dati e backup",
};

export default function ScreenSettings({ active }) {
  const isMobile = useIsMobile();
  // Le Impostazioni sono un elenco corto di categorie: si apre solo quella
  // che serve. La ricerca mostra tutte le schede che contengono le parole
  // scritte, qualunque categoria.
  const [cat, setCat] = useState(null);
  // aprendo o chiudendo una categoria la pagina cambia sotto il dito: un secondo tocco rapido non deve finire
  // sul campo che ora sta lì (lib/toccoFantasma.js)
  useEffect(() => { bloccaTocchi(); }, [cat]);
  const [orbMode, setOrbModeState] = useState("auto");
  useEffect(() => {
    try {
      const v = localStorage.getItem("jarvis:orb2");
      if (v === "on" || v === "off") setOrbModeState(v);
    } catch {}
  }, []);
  function chooseOrbMode(v) {
    setOrbModeState(v);
    try {
      if (v === "auto") localStorage.removeItem("jarvis:orb2");
      else localStorage.setItem("jarvis:orb2", v);
      localStorage.removeItem("jarvis:orb2-lento");
    } catch {}
    window.dispatchEvent(new CustomEvent("jarvis:orb-mode", { detail: v }));
  }
  const [query, setQuery] = useState("");
  const catsRef = useRef(null);
  useEffect(() => {
    if (!active) {
      setCat(null);
      setQuery("");
    }
  }, [active]);
  const searching = query.trim().length > 0;
  useEffect(() => {
    const root = catsRef.current;
    if (!root) return;
    const q = query.trim().toLowerCase();
    root.querySelectorAll(".settings-cat").forEach((wrap) => {
      let any = false;
      wrap.querySelectorAll(":scope > .grid > .card").forEach((card) => {
        const hit = !q || card.textContent.toLowerCase().includes(q);
        card.hidden = !hit;
        if (hit) any = true;
      });
      wrap.dataset.empty = any ? "" : "1";
    });
  }, [query]);
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: "", role: "", city: "", focus: "", phone: "", email: "", catchphrase: "" });
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [theme, setThemeState] = useState("auto");
  const [lastBackup, setLastBackup] = useState(null);
  // Le copie automatiche della domenica (/api/cron/backup, 27 nov 2026): si leggono quando apri Dati, una volta per visita.
  const [copieAuto, setCopieAuto] = useState(null);   // null = non lette, [] = nessuna ancora
  useEffect(() => {
    if (cat !== "dati" || copieAuto !== null) return;
    let vivo = true;
    fetch("/api/backup/automatici", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && Array.isArray(d?.copie)) setCopieAuto(d.copie); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [cat, copieAuto]);
  const [tipsOpen, setTipsOpen] = useState(false);
  // Sport/F1 nascoste per un periodo (sosta estiva, inverno senza gare) —
  // solo locale (vedi lib/hiddenCards.js), non un dato di profilo.
  const [hiddenCards, setHiddenCards] = useState([]);
  useEffect(() => { setHiddenCards(readHiddenCards()); }, []);
  function toggleCardHidden(id) {
    const next = !isCardHidden(id);
    setCardHidden(id, next);
    setHiddenCards(readHiddenCards());
  }

  // Spazio Supabase, costi AI e voce: si leggono solo aprendo "Dati e backup" o cercando, non al primo ingresso in Impostazioni.
  const [dbSize, setDbSize] = useState(null);
  const [apiCosts, setApiCosts] = useState(null);
  const [showApiCosts, setShowApiCosts] = useState(false);
  const [voiceMemoryUsage, setVoiceMemoryUsage] = useState(null);
  const datiLetti = useRef(false);
  useEffect(() => {
    if ((cat !== "dati" && !searching) || datiLetti.current) return;
    datiLetti.current = true;
    fetch("/api/system/db-size").then((r) => r.json()).then(setDbSize).catch(() => {});
    fetch("/api/system/api-costs").then((r) => r.json()).then(setApiCosts).catch(() => {});
    fetch("/api/system/voice-memory-usage").then((r) => r.json()).then(setVoiceMemoryUsage).catch(() => {});
  }, [cat, searching]);
  const ristorantiLetti = useRef(false);
  useEffect(() => {
    if ((cat !== "collegamenti" && !searching) || ristorantiLetti.current || !haFunzione("restoo")) return;
    ristorantiLetti.current = true;
    fetch("/api/restaurants", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (Array.isArray(d)) setRestaurants(d); })
      .catch(() => {});
  }, [cat, searching]);
  useEffect(() => {
    try { setLastBackup(localStorage.getItem(BACKUP_KEY)); } catch {}
  }, []);
  // Item 60: "da quanto usi Jarvis" — letto solo aprendo Profilo o cercando, non al primo ingresso in Impostazioni.
  const [usageStats, setUsageStats] = useState(null);
  useAutoRefresh(() => {
    cachedFetch("/api/usage-stats", { ttlMs: 60 * 60 * 1000 }).then(setUsageStats).catch(() => {});
  }, 60 * 60 * 1000, active && (cat === "profilo" || searching));
  // Ripristino da un file scaricato con "⬇ Scarica backup": due passi, mai
  // uno solo — il file si legge e si mostra cosa contiene ("pending"),
  // solo un secondo tocco esplicito lo manda davvero al server
  // ("restoring"/"done"/"error"). Sostituisce TUTTI i dati attuali, non li
  // unisce: niente che parta da un solo clic su un input file.
  const [restoreStep, setRestoreStep] = useState("idle"); // idle | pending | restoring | done | error
  const [restorePreview, setRestorePreview] = useState(null); // { backup, counts, generatedLabel } | null
  const [restoreError, setRestoreError] = useState(null);
  const [restoreResult, setRestoreResult] = useState(null);

  function handleRestoreFilePicked(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // stesso file scelto due volte di fila deve poter far scattare di nuovo il change
    if (!file) return;
    setRestoreError(null);
    setRestoreStep("pending");
    const reader = new FileReader();
    reader.onload = () => {
      let backup;
      try {
        backup = JSON.parse(reader.result);
      } catch {
        setRestoreStep("error");
        setRestoreError(`Questo file non è un backup di ${APP.nome} leggibile (JSON non valido).`);
        return;
      }
      if (!backup || typeof backup !== "object" || !("profile" in backup)) {
        setRestoreStep("error");
        setRestoreError(`Questo file non sembra un backup di ${APP.nome} — manca il profilo.`);
        return;
      }
      // Un conteggio per tipo, per far vedere prima di toccare nulla cosa
      // c'è davvero dentro — non un numero unico "N righe", che non dice
      // se dentro ci sono i task o le spese.
      const counts = {
        Task: backup.tasks?.length || 0,
        Persone: backup.people?.length || 0,
        Catture: backup.captures?.length || 0,
        Note: backup.memory?.length || 0,
        Obiettivi: (backup.goals?.week?.length || 0) + (backup.goals?.month?.length || 0),
        Debiti: backup.debts?.length || 0,
        Spese: backup.expenses?.length || 0,
        Appuntamenti: backup.appointments?.length || 0,
      };
      setRestorePreview({ backup, counts });
    };
    reader.onerror = () => {
      setRestoreStep("error");
      setRestoreError("Non sono riuscito a leggere il file.");
    };
    reader.readAsText(file);
  }

  async function confirmRestore() {
    if (!restorePreview) return;
    setRestoreStep("restoring");
    setRestoreError(null);
    try {
      const res = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, backup: restorePreview.backup }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "ripristino fallito");
      setRestoreResult(data.counts);
      setRestoreStep("done");
      notifyCapture(); // ogni scheda aperta deve rileggere: i suoi dati non sono più quelli di un attimo fa
    } catch (error) {
      setRestoreStep("error");
      setRestoreError(error.message || "ripristino fallito");
    }
  }

  function cancelRestore() {
    setRestoreStep("idle");
    setRestorePreview(null);
    setRestoreError(null);
  }
  const [links, setLinks] = useState([]);
  const [invite, setInvite] = useState(null); // { url, code } | null
  const [pasteUrl, setPasteUrl] = useState("");
  const [pasteCode, setPasteCode] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [newRestaurantName, setNewRestaurantName] = useState("");
  const [newRestaurantUrl, setNewRestaurantUrl] = useState("");
  const [newRestaurantPhone, setNewRestaurantPhone] = useState("");
  const [restaurantBusy, setRestaurantBusy] = useState(false);
  const [restaurantError, setRestaurantError] = useState(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleAuthMessage, setGoogleAuthMessage] = useState(null);
  const [ticketQueryDraft, setTicketQueryDraft] = useState("");
  // "Connesso" diceva solo che il permesso è salvato, non che funziona: scaduto, la posta del mattino diceva "ricollega"
  // mentre qui restava "Connesso" (27 nov 2026). Si controlla davvero quando apri Collegamenti, una volta per visita.
  const [googleValido, setGoogleValido] = useState(null);   // null = non controllato, true/false = risposta di Google
  useEffect(() => {
    if (cat !== "collegamenti" || !profile?.googleConnected || googleValido !== null) return;
    let vivo = true;
    fetch("/api/auth/google/stato")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d && typeof d.valido === "boolean") setGoogleValido(d.valido); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [cat, profile?.googleConnected, googleValido]);
  // Il risultato del collegamento Google arriva via redirect (vedi
  // /api/auth/google/callback) — un parametro nell'URL, letto una volta
  // sola e ripulito subito, altrimenti un ricaricamento della pagina
  // riproporrebbe lo stesso messaggio all'infinito.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("googleAuth");
    if (result) {
      setGoogleAuthMessage(result);
      setCat("collegamenti");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch {}
    setThemeState(saved === "light" || saved === "auto" || saved === "dark" ? saved : "auto");   // senza una scelta si segue il telefono
  }, []);

  // Modalità mani libere ("Ehi Jarvis"): preferenza di QUESTO telefono, non
  // del profilo — ha senso solo dove tieni davvero il microfono aperto,
  // non è qualcosa da portarsi dietro su un altro dispositivo. Letta e
  // scritta anche da CaptureBar.js, che è dove l'ascolto vero avviene;
  // l'evento la tiene sincronizzata tra i due senza ricaricare la pagina.
  const [handsFree, setHandsFreeState] = useState(false);
  useEffect(() => {
    try { setHandsFreeState(localStorage.getItem("jarvis:hands-free") === "1"); } catch {}
  }, []);
  function setHandsFree(next) {
    setHandsFreeState(next);
    try { localStorage.setItem("jarvis:hands-free", next ? "1" : "0"); } catch {}
    window.dispatchEvent(new Event("jarvis:hands-free-change"));
  }

  // Notifiche push (Parte 6.2, al posto di Telegram): "unsupported" |
  // "denied" | "subscribed" | "unsubscribed" | "loading" | "asking".
  const [pushStatus, setPushStatus] = useState("loading");
  const [pushError, setPushError] = useState(null);
  useEffect(() => {
    getPushStatus().then(setPushStatus).catch(() => setPushStatus("unsupported"));
  }, []);

  async function handleEnablePush() {
    setPushStatus("asking");
    setPushError(null);
    const result = await subscribeToPush();
    setPushStatus(result.ok ? "subscribed" : (await getPushStatus().catch(() => "unsubscribed")));
    if (!result.ok) setPushError(result.reason);
  }

  async function handleDisablePush() {
    setPushStatus("asking");
    await unsubscribeFromPush();
    setPushStatus("unsubscribed");
  }

  // Scelto "auto" in questa sessione: si segue il sistema da subito, senza
  // aspettare la prossima apertura (lo script di layout parte solo al carico).
  useEffect(() => {
    if (theme !== "auto") return undefined;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e) => {
      if (e.matches) document.documentElement.dataset.theme = "light";
      else delete document.documentElement.dataset.theme;
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  // "auto" segue il sistema: qui si applica subito il valore corrente, e
  // lo script in app/layout.js (che gira a ogni apertura) tiene dietro ai
  // cambi giorno/notte del telefono finché la scelta resta "auto".
  function setTheme(next) {
    setThemeState(next);
    const light = next === "light" || (next === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches);
    if (light) {
      document.documentElement.dataset.theme = "light";
    } else {
      delete document.documentElement.dataset.theme;
    }
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  }

  useAutoRefresh(() => {
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.profile) setProfile(d.profile); })
      .catch(() => {});
    fetch("/api/link", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (Array.isArray(d)) setLinks(d); })
      .catch(() => {});
    // Le impostazioni le cambia solo chi le sta guardando: rileggerle
    // ogni 90 secondi serviva a niente (e leggeva il profilo intero,
    // dieta compresa). Ogni dieci minuti, e comunque dopo ogni salvataggio.
  }, 10 * 60 * 1000, active);

  async function handleAddRestaurant(e) {
    e.preventDefault();
    const name = newRestaurantName.trim();
    const restooUrl = newRestaurantUrl.trim();
    const phone = newRestaurantPhone.trim();
    if (!name || (!restooUrl && !phone) || restaurantBusy) return;
    setRestaurantBusy(true);
    setRestaurantError(null);
    try {
      const res = await fetch("/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, restooUrl, phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "aggiunta fallita");
      setRestaurants((prev) => [...prev, data]);
      setNewRestaurantName("");
      setNewRestaurantUrl("");
      setNewRestaurantPhone("");
    } catch (e) {
      setRestaurantError(e.message);
    } finally {
      setRestaurantBusy(false);
    }
  }

  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  async function handleDeleteRestaurant(id) {
    if (!dueTocchi.chiedi(`rist-${id}`)) return;
    setRestaurantBusy(true);
    try {
      const res = await fetch(`/api/restaurants/${id}`, { method: "DELETE" });
      if (!res.ok) { avvisaNonSalvato("il ristorante tolto"); return; }
      setRestaurants((prev) => prev.filter((r) => r.id !== id));
    } catch {
      avvisaNonSalvato("il ristorante tolto");
    } finally {
      setRestaurantBusy(false);
    }
  }

  async function handleGenerateInvite() {
    setLinkBusy(true);
    setLinkError(null);
    try {
      const res = await fetch("/api/link/invite", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "generazione fallita");
      setInvite({ url: data.url, code: data.code });
      const lRes = await fetch("/api/link");
      if (lRes.ok) {
        const l = await lRes.json().catch(() => null);
        if (Array.isArray(l)) setLinks(l);
      }
    } catch (e) {
      setLinkError(e.message);
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleAcceptCode() {
    const url = pasteUrl.trim();
    const code = pasteCode.trim();
    if (!url || !code || linkBusy) return;
    setLinkBusy(true);
    setLinkError(null);
    try {
      const res = await fetch("/api/link/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "collegamento fallito");
      setLinks((prev) => [...prev, data]);
      setPasteUrl("");
      setPasteCode("");
      setInvite(null);
    } catch (e) {
      setLinkError(e.message);
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleUnlink(target) {
    if (!dueTocchi.chiedi(`link-${target.id}`)) return;
    setLinkBusy(true);
    try {
      const res = await fetch(`/api/link/${target.id}`, { method: "DELETE" });
      if (!res.ok) { avvisaNonSalvato("lo scollegamento"); return; }
      setLinks((prev) => prev.filter((l) => l.id !== target.id));
    } catch {
      avvisaNonSalvato("lo scollegamento");
    } finally {
      setLinkBusy(false);
    }
  }

  // Il form riparte dai dati del server solo quando arrivano la prima
  // volta (o cambiano da fuori) — non a ogni giro di refresh, altrimenti
  // si perderebbe quello che stai scrivendo se un refresh periodico
  // arriva mentre sei a metà di una modifica.
  // Si confrontano i VALORI, non l'oggetto: ogni rilettura crea un oggetto nuovo, e toccare un interruttore o tornare sull'app
  // cancellava quello che stavi scrivendo.
  const datiModulo = profile ? JSON.stringify({
    name: profile.name || "",
    role: profile.role || "",
    city: profile.city || "",
    focus: profile.focus || "",
    phone: profile.phone || "",
    email: profile.email || "",
    catchphrase: profile.catchphrase || "",
  }) : null;
  useEffect(() => {
    if (datiModulo) setForm(JSON.parse(datiModulo));
  }, [datiModulo]);
  const ricercaBiglietti = profile ? profile.ticketAlertsQuery || "" : null;
  useEffect(() => {
    if (ricercaBiglietti !== null) setTicketQueryDraft(ricercaBiglietti);
  }, [ricercaBiglietti]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSavedAt(null);
    setSaveError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error("salvataggio fallito");
      const data = await res.json();
      setProfile(data.profile);
      setSavedAt(Date.now());
      notifyCapture();
    } catch {
      setSaveError("Non sono riuscito a salvare — riprova");
    } finally {
      setSaving(false);
    }
  }

  // Un interruttore si salva da solo al tocco — aspettare "Salva" per un
  // sì/no non ha senso come per i campi di testo sopra. Se la scrittura
  // fallisce, si rilegge lo stato vero dal server invece di lasciare
  // a schermo un interruttore che mente su cosa è salvato davvero
  // (come in CardAbitudini per lo stesso motivo).
  async function handleToggleMorningBriefing() {
    if (!profile) return;
    const next = !(profile.morningBriefingEnabled !== false);
    setProfile((p) => ({ ...p, morningBriefingEnabled: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ morningBriefingEnabled: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  async function handleToggleWeeklySummary() {
    if (!profile) return;
    const next = !(profile.weeklySummaryEnabled !== false);
    setProfile((p) => ({ ...p, weeklySummaryEnabled: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weeklySummaryEnabled: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  async function handleToggleWeightReminder() {
    if (!profile) return;
    const next = !(profile.weightReminderEnabled !== false);
    setProfile((p) => ({ ...p, weightReminderEnabled: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weightReminderEnabled: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  async function handleToggleMedicineReminders() {
    if (!profile) return;
    const next = !(profile.medicineRemindersEnabled !== false);
    setProfile((p) => ({ ...p, medicineRemindersEnabled: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medicineRemindersEnabled: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  async function handleToggleMealReminders() {
    if (!profile) return;
    const next = !(profile.mealRemindersEnabled !== false);
    setProfile((p) => ({ ...p, mealRemindersEnabled: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mealRemindersEnabled: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  // Come handleToggleTicketAlerts, per Libero Mail (IMAP) invece di Gmail — nessun OAuth da rifare, solo l'interruttore: le
  // credenziali IMAP stanno nelle variabili d'ambiente del server, non qui. Solo dove la funzione è attiva (lib/app.js).
  async function handleToggleLiberoAlerts() {
    if (!profile) return;
    const next = !profile.liberoAlertsEnabled;
    setProfile((p) => ({ ...p, liberoAlertsEnabled: next }));
    try {
      const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ liberoAlertsEnabled: next }) });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      setProfile((p) => ({ ...p, liberoAlertsEnabled: !next }));
    }
  }

  async function handleToggleTicketAlerts() {
    if (!profile) return;
    const next = !profile.ticketAlertsEnabled;
    setProfile((p) => ({ ...p, ticketAlertsEnabled: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketAlertsEnabled: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  // Si salva solo quando si esce dal campo (blur), non a ogni tasto — un
  // filtro di ricerca non ha bisogno del salvataggio istantaneo degli
  // interruttori sopra, e salvare a ogni carattere sprecherebbe solo
  // scritture per un valore ancora a metà.
  async function handleSaveTicketQuery(value) {
    if (!profile || value === (profile.ticketAlertsQuery || "")) return;
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketAlertsQuery: value || null }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  // Un controllo al giorno cerca sul web notizie per ognuna di queste
  // voci (vedi app/api/cron/ticket-alerts, lib/ticketWatch.js) — non serve
  // Gmail collegato, funziona indipendentemente da quello.
  async function handleDisconnectGoogle() {
    if (!profile || googleBusy) return;
    setGoogleBusy(true);
    try {
      const res = await fetch("/api/auth/google/disconnect", { method: "POST" });
      if (!res.ok) throw new Error("disconnessione fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("la disconnessione da Google");
    } finally {
      setGoogleBusy(false);
    }
  }

  // Mette in pausa la pressione degli obiettivi di calorie — non tocca
  // nessun'altra scheda, solo Nutrizione oggi la legge (vedi
  // CardNutrizione). Spegnersi da sola alla data non serve: la si
  // riaccende a mano, com'è già per l'interruttore sopra.
  async function handleToggleVacation() {
    if (!profile) return;
    const next = !profile.vacationMode;
    setProfile((p) => ({ ...p, vacationMode: next }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vacationMode: next }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
      notifyCapture();
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  async function handleVacationUntilChange(value) {
    setProfile((p) => ({ ...p, vacationUntil: value || null }));
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vacationUntil: value || null }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      const data = await res.json();
      setProfile(data.profile);
    } catch {
      avvisaNonSalvato("l'impostazione");
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh?.profile) setProfile(fresh.profile);
    }
  }

  const connectedLinks = links.filter((l) => l.status === "collegato");

  // (7 dic 2026, "semplifica quello che si vede aprendo una sezione") in Jarvis ogni riquadro è una riga col suo titolo: si apre
  // toccandola. L'apertura sta in data-aperta sull'elemento, così nessun riquadro va riscritto. Cercando, si vede tutto aperto.
  const aSchede = APP.id === "jarvis" && !searching;
  const apriChiudi = (e) => {
    if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
    const testa = e.target.closest(".card-head");
    if (!testa || e.target.closest("button, a, input, select, label")) return;
    e.preventDefault();
    const card = testa.closest(".card");
    card.dataset.aperta = card.dataset.aperta === "1" ? "0" : "1";
    testa.querySelector(".card-title")?.setAttribute("aria-expanded", String(card.dataset.aperta === "1"));
  };
  useEffect(() => {
    if (!aSchede) return;
    for (const titolo of catsRef.current?.querySelectorAll(".card-head .card-title") || []) {
      const card = titolo.closest(".card");
      // lo stato dei collegamenti si apre da solo; tornando da Google, anche il riquadro di Gmail
      if (!card.dataset.aperta && (card.id === "card-settings-stato-collegamenti" || (googleAuthMessage && card.id === "card-settings-ticket-alerts"))) card.dataset.aperta = "1";
      titolo.tabIndex = 0;
      titolo.setAttribute("aria-expanded", String(card.dataset.aperta === "1"));
    }
  }, [aSchede, cat, active, googleAuthMessage]);

  return (
    <section id="screen-settings" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Impostazioni</TitoloGrande>
      <header className="corpo-testa">
        <h1 className="home-frase">
          {cat !== null && !searching
            ? CATEGORY_LABELS[cat]
            : links.length > 0
              ? `${form.name ? `${form.name}, ` : ""}${connectedLinks.length === 1 ? "hai 1 collegamento attivo" : `hai ${connectedLinks.length} collegamenti attivi`} su ${links.length}.`
              : `${form.name ? `${form.name}, qui` : "Qui"} regoli ${APP.nome} a modo tuo.`}
        </h1>
      </header>
      {cat === null && (
        <input
          type="search"
          className="settings-search"
          placeholder="Cerca un'impostazione"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Cerca un'impostazione"
        />
      )}
      {!searching && cat === null && (
        <div className="settings-rows" role="list">
          <button type="button" role="listitem" className="settings-row" onClick={() => setCat("profilo")}>
            <span className="settings-row-icon" aria-hidden="true"><CatIconUser /></span>
            <span className="settings-row-text">
              <span className="settings-row-label">Profilo e aspetto</span>
              <span className="settings-row-sub">Il tuo profilo, il tema e le schede della Home</span>
            </span>
            <span className="settings-row-arrow" aria-hidden="true">›</span>
          </button>
          <button type="button" role="listitem" className="settings-row" onClick={() => setCat("avvisi")}>
            <span className="settings-row-icon" aria-hidden="true"><CatIconBell /></span>
            <span className="settings-row-text">
              <span className="settings-row-label">Notifiche e promemoria</span>
              <span className="settings-row-sub">Avvisi, promemoria e automazioni</span>
            </span>
            <span className="settings-row-arrow" aria-hidden="true">›</span>
          </button>
          <button type="button" role="listitem" className="settings-row" onClick={() => setCat("collegamenti")}>
            <span className="settings-row-icon" aria-hidden="true"><CatIconPlug /></span>
            <span className="settings-row-text">
              <span className="settings-row-label">Collegamenti</span>
              <span className="settings-row-sub">Account collegati, app gemella e ristoranti</span>
            </span>
            <span className="settings-row-arrow" aria-hidden="true">›</span>
          </button>
          <button type="button" role="listitem" className="settings-row" onClick={() => setCat("dati")}>
            <span className="settings-row-icon" aria-hidden="true"><CatIconDatabase /></span>
            <span className="settings-row-text">
              <span className="settings-row-label">Dati e backup</span>
              <span className="settings-row-sub">Copie di sicurezza e consigli</span>
            </span>
            <span className="settings-row-arrow" aria-hidden="true">›</span>
          </button>
        </div>
      )}

      {!searching && cat !== null && (
        <div className="settings-cat-bar">
          <button type="button" className="home-sheet-back" onClick={() => setCat(null)}>‹ Impostazioni</button>
        </div>
      )}

      <div ref={catsRef} className={aSchede ? "imp-chiuse" : undefined} onClick={aSchede ? apriChiudi : undefined} onKeyDown={aSchede ? apriChiudi : undefined}>
        {(searching || cat === "profilo") && <SettingsProfilo cat={cat} chooseOrbMode={chooseOrbMode} form={form} handleSubmit={handleSubmit} handsFree={handsFree} hiddenCards={hiddenCards} orbMode={orbMode} saveError={saveError} savedAt={savedAt} saving={saving} searching={searching} setForm={setForm} setHandsFree={setHandsFree} setTheme={setTheme} theme={theme} toggleCardHidden={toggleCardHidden} usageStats={usageStats} />}
        {(searching || cat === "avvisi") && <SettingsAvvisi active={active} cat={cat} handleDisablePush={handleDisablePush} handleEnablePush={handleEnablePush} handleToggleMealReminders={handleToggleMealReminders} handleToggleMedicineReminders={handleToggleMedicineReminders} handleToggleMorningBriefing={handleToggleMorningBriefing} handleToggleVacation={handleToggleVacation} handleToggleWeeklySummary={handleToggleWeeklySummary} handleToggleWeightReminder={handleToggleWeightReminder} handleVacationUntilChange={handleVacationUntilChange} isMobile={isMobile} profile={profile} pushError={pushError} pushStatus={pushStatus} searching={searching} />}
        {(searching || cat === "collegamenti") && <SettingsCollegamenti EXTERNAL_LINKS={EXTERNAL_LINKS} active={active} cat={cat} connectedLinks={connectedLinks} dueTocchi={dueTocchi} googleAuthMessage={googleAuthMessage} googleBusy={googleBusy} googleValido={googleValido} handleAcceptCode={handleAcceptCode} handleAddRestaurant={handleAddRestaurant} handleDeleteRestaurant={handleDeleteRestaurant} handleDisconnectGoogle={handleDisconnectGoogle} handleGenerateInvite={handleGenerateInvite} handleSaveTicketQuery={handleSaveTicketQuery} handleToggleLiberoAlerts={handleToggleLiberoAlerts} handleToggleTicketAlerts={handleToggleTicketAlerts} handleUnlink={handleUnlink} invite={invite} linkBusy={linkBusy} linkError={linkError} newRestaurantName={newRestaurantName} newRestaurantPhone={newRestaurantPhone} newRestaurantUrl={newRestaurantUrl} pasteCode={pasteCode} pasteUrl={pasteUrl} profile={profile} restaurantBusy={restaurantBusy} restaurantError={restaurantError} restaurants={restaurants} searching={searching} setNewRestaurantName={setNewRestaurantName} setNewRestaurantPhone={setNewRestaurantPhone} setNewRestaurantUrl={setNewRestaurantUrl} setPasteCode={setPasteCode} setPasteUrl={setPasteUrl} setTicketQueryDraft={setTicketQueryDraft} ticketQueryDraft={ticketQueryDraft} />}
        {(searching || cat === "dati") && <SettingsDati BACKUP_KEY={BACKUP_KEY} apiCosts={apiCosts} cancelRestore={cancelRestore} cat={cat} confirmRestore={confirmRestore} copieAuto={copieAuto} dbSize={dbSize} handleRestoreFilePicked={handleRestoreFilePicked} lastBackup={lastBackup} restoreError={restoreError} restorePreview={restorePreview} restoreResult={restoreResult} restoreStep={restoreStep} searching={searching} setLastBackup={setLastBackup} setShowApiCosts={setShowApiCosts} setTipsOpen={setTipsOpen} showApiCosts={showApiCosts} tipsOpen={tipsOpen} voiceMemoryUsage={voiceMemoryUsage} />}
      </div>
    </section>
  );
}
