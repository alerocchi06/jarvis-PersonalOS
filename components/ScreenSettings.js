"use client";

import { useEffect, useRef, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch, clearPersisted } from "@/lib/fetchCache";
import { useIsMobile } from "@/lib/useIsMobile";
import CardAutomazioni from "./CardAutomazioni";
import { IconBell, IconBolt, IconCalendar, IconDatabase, IconExternalLink, IconEye, IconLink, IconPalette, IconPlug, IconSettings, IconSparkles, IconSun, IconTicket, IconUser } from "./icons";
import { IconUser as CatIconUser, IconBell as CatIconBell, IconPlug as CatIconPlug, IconDatabase as CatIconDatabase } from "./icons";
import InfoButton from "./InfoButton";
import { getPushStatus, subscribeToPush, unsubscribeFromPush } from "@/lib/pushClient";
import { readHiddenCards, isCardHidden, setCardHidden } from "@/lib/hiddenCards";
import CardIncarichi from "./CardIncarichi";
import { APP, haFunzione } from "@/lib/app";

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
  { name: "Vercel", desc: "Dove gira il sito — deploy, dominio, variabili d'ambiente, i cron", url: "https://vercel.com/dashboard" },
  { name: "Anthropic Console", desc: `La chiave con cui ${APP.nome} capisce quello che scrivi o dici`, url: "https://console.anthropic.com" },
  { name: "OpenAI Platform", desc: "Trascrive le note vocali dettate al bot Telegram", url: "https://platform.openai.com/api-keys" },
  { name: "ElevenLabs", desc: "La voce che ti risponde — piano gratuito, tetto a 9.000 caratteri/mese", url: "https://elevenlabs.io/app/settings/api-keys" },
  { name: "Honcho", desc: "La memoria a lungo termine — 20$ di credito gratis, mai rinnovato", url: "https://app.honcho.dev" },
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

  // Spazio Supabase usato — letto una volta all'apertura di Impostazioni,
  // non un giro periodico (vedi app/api/system/db-size).
  const [dbSize, setDbSize] = useState(null);
  useEffect(() => {
    fetch("/api/system/db-size").then((r) => r.json()).then(setDbSize).catch(() => {});
  }, []);

  // Costo stimato delle chiamate al modello con ricerca web ("tieni
  // d'occhio", "cercami") — nato dalla sera in cui i test hanno esaurito
  // il credito Anthropic senza nessun modo di vederlo in anticipo.
  const [apiCosts, setApiCosts] = useState(null);
  const [showApiCosts, setShowApiCosts] = useState(false);
  useEffect(() => {
    fetch("/api/system/api-costs").then((r) => r.json()).then(setApiCosts).catch(() => {});
  }, []);
  // Voce (ElevenLabs, tetto mensile) e memoria (Honcho, tetto a vita) —
  // stessa idea di apiCosts qui sopra: farli vedere prima che diventino un
  // problema, non dopo.
  const [voiceMemoryUsage, setVoiceMemoryUsage] = useState(null);
  useEffect(() => {
    fetch("/api/system/voice-memory-usage").then((r) => r.json()).then(setVoiceMemoryUsage).catch(() => {});
  }, []);
  useEffect(() => {
    try { setLastBackup(localStorage.getItem(BACKUP_KEY)); } catch {}
  }, []);
  // Item 60: "da quanto usi Jarvis" — piano, non cambia mai da un giro
  // all'altro (un'ora basta e avanza).
  const [usageStats, setUsageStats] = useState(null);
  useAutoRefresh(() => {
    cachedFetch("/api/usage-stats", { ttlMs: 60 * 60 * 1000 }).then(setUsageStats).catch(() => {});
  }, 60 * 60 * 1000, active);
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
      .then((r) => r.json())
      .then((d) => setProfile(d.profile))
      .catch(() => {});
    fetch("/api/link", { cache: "no-store" })
      .then((r) => r.json())
      .then(setLinks)
      .catch(() => {});
    fetch("/api/restaurants", { cache: "no-store" })
      .then((r) => r.json())
      .then(setRestaurants)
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

  async function handleDeleteRestaurant(id) {
    if (!window.confirm("Togliere questo ristorante dalla prenotazione automatica?")) return;
    setRestaurantBusy(true);
    try {
      const res = await fetch(`/api/restaurants/${id}`, { method: "DELETE" });
      if (!res.ok) return;
      setRestaurants((prev) => prev.filter((r) => r.id !== id));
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
      const l = await fetch("/api/link").then((r) => r.json());
      setLinks(l);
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
    if (!window.confirm(`Scollegare da ${target.peerName || "questa istanza"}? I debiti e gli appuntamenti registrati con questo nome smetteranno di sincronizzarsi.`)) return;
    setLinkBusy(true);
    try {
      const res = await fetch(`/api/link/${target.id}`, { method: "DELETE" });
      if (!res.ok) return;
      setLinks((prev) => prev.filter((l) => l.id !== target.id));
    } finally {
      setLinkBusy(false);
    }
  }

  // Il form riparte dai dati del server solo quando arrivano la prima
  // volta (o cambiano da fuori) — non a ogni giro di refresh, altrimenti
  // si perderebbe quello che stai scrivendo se un refresh periodico
  // arriva mentre sei a metà di una modifica.
  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name || "",
      role: profile.role || "",
      city: profile.city || "",
      focus: profile.focus || "",
      phone: profile.phone || "",
      email: profile.email || "",
      catchphrase: profile.catchphrase || "",
    });
    setTicketQueryDraft(profile.ticketAlertsQuery || "");
  }, [profile]);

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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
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
      const fresh = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (fresh) setProfile(fresh.profile);
    }
  }

  const connectedLinks = links.filter((l) => l.status === "collegato");

  return (
    <section id="screen-settings" className={`screen${active ? " active" : ""}`}>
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

      <div ref={catsRef}>
        <div className="settings-cat" hidden={!searching && cat !== "profilo"}>
          <div className="grid">
            <div className="card c6" id="card-settings-profile">
              <div className="card-head"><h3 className="card-title"><IconUser className="settings-title-icon" aria-hidden="true" />Profilo</h3></div>
              <form className="settings-form" onSubmit={handleSubmit}>
                <div className="settings-form-grid">
                  <label className="settings-field">
                    <span>Nome</span>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </label>
                  <label className="settings-field">
                    <span>Ruolo</span>
                    <input
                      type="text"
                      value={form.role}
                      onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                      placeholder="es. Sviluppatore"
                    />
                  </label>
                  <label className="settings-field">
                    <span>Città</span>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                      placeholder="es. Milano"
                    />
                  </label>
                  <label className="settings-field">
                    <span>Focus di oggi</span>
                    <input
                      type="text"
                      value={form.focus}
                      onChange={(e) => setForm((f) => ({ ...f, focus: e.target.value }))}
                      placeholder="Compare in Home, sotto il saluto"
                    />
                  </label>
                  <label className="settings-field">
                    <span>Un tuo modo di dire</span>
                    <input
                      type="text"
                      value={form.catchphrase}
                      onChange={(e) => setForm((f) => ({ ...f, catchphrase: e.target.value }))}
                      placeholder="es. Diamoci dentro — compare ogni tanto nel saluto"
                    />
                  </label>
                  <label className="settings-field">
                    <span>Telefono</span>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="Usato nella prenotazione automatica"
                    />
                  </label>
                  <label className="settings-field">
                    <span>Email</span>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="Usata nella prenotazione automatica"
                    />
                  </label>
                </div>
                <div className="settings-form-actions">
                  <button type="submit" disabled={saving}>{saving ? "Salvo…" : "Salva"}</button>
                  {savedAt && !saveError && <span className="settings-saved">Salvato ✓</span>}
                  {saveError && <span className="settings-error">{saveError}</span>}
                </div>
              </form>
            </div>

            <div className="card c6" id="card-settings-appearance">
              <div className="card-head"><h3 className="card-title"><IconPalette className="settings-title-icon" aria-hidden="true" />Aspetto</h3></div>
              <span className="card-sub">Tema</span>
              <div className="view-switch" style={{ width: "fit-content" }}>
                <button className={theme === "dark" ? "active" : ""} onClick={() => setTheme("dark")} type="button">Scuro</button>
                <button className={theme === "light" ? "active" : ""} onClick={() => setTheme("light")} type="button">Chiaro</button>
                <button className={theme === "auto" ? "active" : ""} onClick={() => setTheme("auto")} type="button" title="Come il telefono: chiaro di giorno, scuro di notte">Automatico</button>
              </div>
              <span className="card-sub">Anello 3D della Home</span>
              <div className="view-switch" style={{ width: "fit-content" }}>
                <button className={orbMode === "auto" ? "active" : ""} onClick={() => chooseOrbMode("auto")} type="button" title="Si spegne da solo se il computer fa fatica">Automatico</button>
                <button className={orbMode === "on" ? "active" : ""} onClick={() => chooseOrbMode("on")} type="button">Sempre</button>
                <button className={orbMode === "off" ? "active" : ""} onClick={() => chooseOrbMode("off")} type="button" title="Più leggero e veloce, soprattutto su computer meno potenti">Spento</button>
              </div>
              <span className="card-sub">Voce</span>
              <div className="settings-toggle-list">
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Modalità mani libere ("Ehi {APP.nome}")
                      <InfoButton
                        label="Modalità mani libere"
                        text={`Il microfono resta acceso ad aspettare "Ehi ${APP.nome}", solo mentre questa scheda è aperta in primo piano e lo schermo è acceso — si ferma da solo appena la chiudi, cambi app o blocchi lo schermo. Consuma più batteria di quanto normalmente farebbe, tienila accesa solo quando ti serve davvero (es. mani impegnate in cucina).`}
                      />
                    </span>
                  </div>
                  <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} />
                </label>
              </div>
            </div>

            <div className="card c6" id="card-settings-app">
              <div className="card-head">
                <h3 className="card-title"><IconSettings className="settings-title-icon" aria-hidden="true" />App</h3>
                {/* Aspetto Nuovo: "Esci" vive qui invece che nella barra in alto
                    (nel Classico questo bottone è nascosto e resta quello là). */}
                <button
                  type="button"
                  className="refresh-btn settings-logout-btn"
                  onClick={async () => {
                    clearPersisted();
            await fetch("/api/auth/logout", { method: "POST" });
            try { navigator.serviceWorker?.controller?.postMessage({ tipo: "pulisci" }); } catch {}
                    window.location.href = "/login";
                  }}
                >
                  Esci
                </button>
              </div>
              <div className="settings-note-list">
                <div className="settings-note">
                  <span className="settings-note-label">
                    Abitudini, obiettivo calorie, squadra, titoli
                    <InfoButton label="Abitudini, obiettivo calorie, squadra, titoli" text="Si modificano direttamente dalle rispettive schede (Oggi e Corpo) — restano lì insieme ai dati a cui appartengono." />
                  </span>
                </div>
                <div className="settings-note">
                  <span className="settings-note-label">
                    Memoria
                    <InfoButton label="Memoria" text="Le note libere non vengono più cancellate automaticamente — restano finché non le rimuovi a mano dalla Review." />
                  </span>
                </div>
                {usageStats?.daysUsing != null && (
                  <div className="settings-note">
                    <span className="settings-note-label">Da quanto lo usi</span>
                    <span className="settings-note-body">
                      {usageStats.daysUsing === 0 ? "Da oggi" : `Da ${usageStats.daysUsing} ${usageStats.daysUsing === 1 ? "giorno" : "giorni"}`}
                      {usageStats.totalTasksDone > 0 && ` · ${usageStats.totalTasksDone} task chiusi in totale`}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="card c6" id="card-settings-home-cards">
              <div className="card-head">
                <h3 className="card-title">
                  <IconEye className="settings-title-icon" aria-hidden="true" />
                  Schede di Home
                  <InfoButton label="Schede di Home" text="Nascondi temporaneamente una scheda informativa quando non ti serve (es. F1 in inverno, Sport durante la sosta estiva) — resta tutto salvato, torna a comparire appena la riattivi." />
                </h3>
              </div>
              <div className="settings-toggle-list">
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">Sport</span>
                  </div>
                  <input type="checkbox" checked={!hiddenCards.includes("sport")} onChange={() => toggleCardHidden("sport")} />
                </label>
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">F1</span>
                  </div>
                  <input type="checkbox" checked={!hiddenCards.includes("f1")} onChange={() => toggleCardHidden("f1")} />
                </label>
              </div>
            </div>
          </div>
        </div>
        <div className="settings-cat" hidden={!searching && cat !== "avvisi"}>
          <div className="grid">
            <div className="card c6" id="card-settings-notifications">
              <div className="card-head"><h3 className="card-title"><IconBell className="settings-title-icon" aria-hidden="true" />Notifiche</h3></div>
              <div className="settings-note-list">
                <div className="settings-note">
                  <span className="settings-note-label">
                    Notifiche push
                    <InfoButton
                      label="Notifiche push"
                      text={`Al posto dei messaggi che ${APP.nome} mandava su Telegram — riepilogo mattutino, promemoria, biglietti, tutto qui invece che in un'altra app. Restano sul dispositivo dove le attivi: da telefono e computer separatamente, se li usi entrambi.`}
                    />
                  </span>
                </div>
                {pushStatus === "unsupported" && (
                  <span className="settings-error">Questo browser non supporta le notifiche push.</span>
                )}
                {pushStatus === "denied" && (
                  <span className="settings-error">Permesso negato — va riattivato dalle impostazioni del browser/telefono per questo sito.</span>
                )}
                {(pushStatus === "unsubscribed" || pushStatus === "asking") && (
                  <button type="button" className="settings-backup-btn" onClick={handleEnablePush} disabled={pushStatus === "asking"}>
                    {pushStatus === "asking" ? "Attivo…" : "Attiva notifiche"}
                  </button>
                )}
                {pushStatus === "subscribed" && (
                  <>
                    <span className="settings-saved">Notifiche attive su questo dispositivo ✓</span>
                    <button type="button" className="settings-backup-btn" onClick={handleDisablePush}>Disattiva</button>
                  </>
                )}
                {pushError && <span className="settings-error">{pushError}</span>}
              </div>
            </div>

            <div className="card c6" id="card-settings-automations">
              <div className="card-head"><h3 className="card-title"><IconBolt className="settings-title-icon" aria-hidden="true" />Automazioni</h3></div>
              <div className="settings-toggle-list">
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Riepilogo mattutino
                      <InfoButton label='Riepilogo mattutino' text={'Una notifica ogni mattina con impegni, task e obiettivi della settimana.'} />
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile?.morningBriefingEnabled !== false}
                    onChange={handleToggleMorningBriefing}
                  />
                </label>
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Riepilogo settimanale
                      <InfoButton label='Riepilogo settimanale' text={'Ogni lunedì, dentro il riepilogo mattutino: quanti task hai chiuso, quanto hai speso e la tua striscia di abitudini nella settimana appena passata.'} />
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile?.weeklySummaryEnabled !== false}
                    onChange={handleToggleWeeklySummary}
                  />
                </label>
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Promemoria peso del sabato
                      <InfoButton label='Promemoria peso del sabato' text={`Una notifica ogni sabato mattina che ricorda di mandare il peso al medico — il pulsante vero resta in Salute, ${APP.nome} non lo manda da sola.`} />
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile?.weightReminderEnabled !== false}
                    onChange={handleToggleWeightReminder}
                  />
                </label>
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Promemoria medicine
                      <InfoButton label='Promemoria medicine' text={'Una notifica in mattinata, primo pomeriggio e sera se un farmaco della tua dieta non risulta ancora segnato come preso in quella fascia.'} />
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile?.medicineRemindersEnabled !== false}
                    onChange={handleToggleMedicineReminders}
                  />
                </label>
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Promemoria pasti
                      <InfoButton label='Promemoria pasti' text={'Un avviso per ogni pasto della tua dieta (colazione, spuntini, pranzo, cena) se non risulta ancora registrato nulla nella sua fascia oraria.'} />
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile?.mealRemindersEnabled !== false}
                    onChange={handleToggleMealReminders}
                  />
                </label>
              </div>
            </div>

            {/* Su desktop "Incarichi" vive nella colonna a sinistra (vedi
                TopBar.js) — qui resta solo su telefono, dove quella colonna
                non esiste. isMobile parte da null finché il browser non ha
                deciso: niente card (e niente sue fetch) finché non lo sa
                per certo, né qui né lì, per non montarla due volte. */}
            {isMobile === true && haFunzione("incarichi") && <CardIncarichi />}

            <div className="card c6" id="card-settings-vacation">
              <div className="card-head"><h3 className="card-title"><IconSun className="settings-title-icon" aria-hidden="true" />Modalità vacanza</h3></div>
              <div className="settings-toggle-list">
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      In pausa
                      <InfoButton label='In pausa' text={'Mette in pausa l\'obiettivo calorico in Nutrizione, senza doverlo spegnere a mano.'} />
                    </span>
                  </div>
                  <input type="checkbox" checked={Boolean(profile?.vacationMode)} onChange={handleToggleVacation} />
                </label>
                {profile?.vacationMode && (
                  <label className="settings-field">
                    <span>Fino al (opzionale)</span>
                    <input
                      type="date"
                      value={profile?.vacationUntil || ""}
                      onChange={(e) => handleVacationUntilChange(e.target.value)}
                    />
                  </label>
                )}
              </div>
            </div>

            {haFunzione("biglietti") && (
            <div className="card c6" id="card-settings-ticket-alerts">
              <div className="card-head"><h3 className="card-title"><IconTicket className="settings-title-icon" aria-hidden="true" />Avvisi biglietti (Gmail)</h3></div>
              {googleAuthMessage === "ok" && <span className="settings-error" style={{ color: "var(--accent)" }}>Gmail collegato correttamente.</span>}
              {googleAuthMessage === "denied" && <span className="settings-error">Collegamento annullato — nessun accesso concesso.</span>}
              {googleAuthMessage === "error" && <span className="settings-error">Qualcosa è andato storto nel collegamento — riprova.</span>}
              {profile?.googleConnected ? (
                <>
                  <div className="settings-note">
                    <span className="settings-note-label">Connesso</span>
                    <span className="settings-note-body">{profile.googleConnectedEmail}</span>
                  </div>
                  <div className="settings-toggle-list">
                    <label className="settings-toggle">
                      <div>
                        <span className="settings-toggle-label">
                          Avvisami
                          <InfoButton label='Avvisami' text={`${APP.nome} controlla la posta e ti manda una notifica quando trova un'email che sembra una conferma d'acquisto biglietti.`} />
                        </span>
                      </div>
                      <input type="checkbox" checked={Boolean(profile.ticketAlertsEnabled)} onChange={handleToggleTicketAlerts} />
                    </label>
                  </div>
                  <label className="settings-field">
                    <span>Filtro (evento/artista, opzionale)</span>
                    <input
                      type="text"
                      value={ticketQueryDraft}
                      placeholder="es. un concerto"
                      onChange={(e) => setTicketQueryDraft(e.target.value)}
                      onBlur={(e) => handleSaveTicketQuery(e.target.value)}
                    />
                  </label>
                  <button type="button" className="settings-backup-btn" onClick={handleDisconnectGoogle} disabled={googleBusy}>
                    {googleBusy ? "Disconnessione…" : "Disconnetti Gmail"}
                  </button>
                  <div className="settings-note">
                    <span className="settings-note-body">Con lo stesso collegamento {APP.nome} può anche copiare i tuoi nuovi appuntamenti sul Google Calendar (permesso «crea eventi», niente di più). Se hai collegato Gmail prima di novembre 2026, scollega e ricollega per darglielo; serve anche che l'API di Google Calendar sia attiva nel tuo progetto Google Cloud.</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="settings-note">
                    <span className="settings-note-label">
                      Sola lettura
                      <InfoButton label="Sola lettura" text={`Collega la tua Gmail per farti avvisare con una notifica quando arriva un'email con i biglietti di un evento. ${APP.nome} può solo leggere, mai scrivere o cancellare.`} />
                    </span>
                  </div>
                  <a className="settings-backup-btn" href="/api/auth/google/start" style={{ display: "inline-block", textDecoration: "none", textAlign: "center" }}>Collega Gmail</a>
                </>
              )}
            </div>
            )}
            {haFunzione("libero") && (
              <div className="card c6" id="card-settings-libero-alerts">
                <div className="card-head"><h3 className="card-title"><IconTicket className="settings-title-icon" aria-hidden="true" />Avvisi biglietti (Libero Mail)</h3></div>
                <div className="settings-note">
                  <span className="settings-note-label">Sola lettura, via IMAP</span>
                  <span className="settings-note-body">Legge la tua casella Libero Mail (utente e password impostati dal server, mai qui) e ti avvisa con una notifica quando trova un'email che sembra una conferma d'acquisto biglietti. {APP.nome} può solo leggere, mai scrivere o cancellare.</span>
                </div>
                <div className="settings-toggle-list">
                  <label className="settings-toggle">
                    <div><span className="settings-toggle-label">Avvisami</span></div>
                    <input type="checkbox" checked={Boolean(profile?.liberoAlertsEnabled)} onChange={handleToggleLiberoAlerts} />
                  </label>
                </div>
                <label className="settings-field">
                  <span>Filtro (evento/artista, opzionale)</span>
                  <input type="text" value={ticketQueryDraft} placeholder="es. un concerto" onChange={(e) => setTicketQueryDraft(e.target.value)} onBlur={(e) => handleSaveTicketQuery(e.target.value)} />
                </label>
              </div>
            )}
            {haFunzione("automazioni") && <CardAutomazioni active={active} />}
          </div>
        </div>
        <div className="settings-cat" hidden={!searching && cat !== "collegamenti"}>
          <div className="grid">
            <div className="card c6" id="card-settings-links">
              <div className="card-head"><h3 className="card-title"><IconPlug className="settings-title-icon" aria-hidden="true" />Servizi esterni</h3></div>
              <div className="settings-note-list">
                {EXTERNAL_LINKS.map((link) => (
                  <a key={link.name} className="settings-note settings-link-row-external" href={link.url} target="_blank" rel="noopener noreferrer">
                    <div>
                      <span className="settings-note-label">{link.name} <IconExternalLink className="settings-link-external-icon" aria-hidden="true" /></span>
                      <span className="settings-note-body">{link.desc}</span>
                    </div>
                  </a>
                ))}
              </div>
            </div>

            <div className="card c12" id="card-settings-link">
              <div className="card-head"><h3 className="card-title"><IconLink className="settings-title-icon" aria-hidden="true" />{APP.nome} collegati</h3></div>

              <div className="settings-link-section">
                {connectedLinks.map((l) => (
                  <div className="settings-link-row" key={l.id}>
                    <div className="settings-note">
                      <span className="settings-note-label">{l.peerName || `un altro ${APP.nome}`}</span>
                      <span className="settings-note-body">Un debito/credito o un appuntamento con questo nome si sincronizza in automatico con la sua istanza.</span>
                    </div>
                    <button type="button" className="settings-backup-btn" onClick={() => handleUnlink(l)} disabled={linkBusy}>
                      Scollega
                    </button>
                  </div>
                ))}
                {connectedLinks.length === 0 && (
                  <span className="dim" style={{ fontSize: "12px" }}>Nessun {APP.nome} collegato ancora</span>
                )}
              </div>

              <div className="settings-link-section">
                <div className="settings-note">
                  <span className="settings-note-label">
                    Genera un invito
                    <InfoButton label="Genera un invito" text={`Un PIN a 6 cifre, valido una volta sola — mandalo all'altra persona insieme al tuo indirizzo (fuori da qui: messaggio, di persona…). Se ne puoi generare quanti ne servono, uno per ogni ${APP.nome} a cui vuoi collegarti.`} />
                  </span>
                </div>
                <button type="button" className="settings-backup-btn" onClick={handleGenerateInvite} disabled={linkBusy}>
                  {linkBusy ? "…" : "Genera invito"}
                </button>
                {invite && (
                  <div className="settings-note-list">
                    <div className="settings-note">
                      <span className="settings-note-label">Il tuo indirizzo</span>
                      <input readOnly className="settings-link-input" value={invite.url} onFocus={(e) => e.target.select()} />
                    </div>
                    <div className="settings-note">
                      <span className="settings-note-label">Il PIN</span>
                      <input readOnly className="settings-link-input settings-pin-input" value={invite.code} onFocus={(e) => e.target.select()} />
                    </div>
                  </div>
                )}
              </div>

              <div className="settings-link-section">
                <div className="settings-note">
                  <span className="settings-note-label">Oppure collegati a un'altra istanza</span>
                </div>
                <div className="settings-pair-row">
                  <input
                    type="text"
                    className="settings-link-input"
                    placeholder="Il suo indirizzo (es. https://profilo2-….vercel.app)"
                    value={pasteUrl}
                    onChange={(e) => setPasteUrl(e.target.value)}
                  />
                  <div className="settings-pair-inline">
                    <input
                      type="text"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      className="settings-link-input"
                      placeholder="Il suo PIN"
                      value={pasteCode}
                      onChange={(e) => setPasteCode(e.target.value)}
                    />
                    <button type="button" className="settings-backup-btn" onClick={handleAcceptCode} disabled={linkBusy || !pasteUrl.trim() || !pasteCode.trim()}>
                      Collega
                    </button>
                  </div>
                </div>
                {linkError && <span className="settings-error">{linkError}</span>}
              </div>
            </div>

            {haFunzione("restoo") && (
            <div className="card c12" id="card-settings-restaurants">
              <div className="card-head"><h3 className="card-title"><IconCalendar className="settings-title-icon" aria-hidden="true" />Ristoranti e prenotazioni</h3></div>
              <div className="settings-link-section">
                <div className="settings-note">
                  <span className="settings-note-label">
                    Solo per i ristoranti registrati qui
                    <InfoButton
                      label="Solo per i ristoranti registrati qui"
                      text={`Catturando "prenota da [nome] venerdì alle 20 per 4" ${APP.nome} ti prepara la prenotazione. Con il numero di telefono del locale compaiono due tasti: "Scrivi su WhatsApp" (messaggio già scritto, premi tu invia) e "Chiama". Con il link della pagina myrestoo.net (sulla scheda Google Maps, sotto "Prenota un tavolo") ${APP.nome} può anche prenotare da solo, ma solo dopo il tuo sì. Per i locali non registrati restano i link da aprire a mano.`}
                    />
                  </span>
                </div>
                {restaurants.map((r) => (
                  <div className="settings-link-row" key={r.id}>
                    <div className="settings-note">
                      <span className="settings-note-label">{r.name}</span>
                      <span className="settings-note-body">{[r.phone, r.restooUrl].filter(Boolean).join(" · ")}</span>
                    </div>
                    <button type="button" className="settings-backup-btn" onClick={() => handleDeleteRestaurant(r.id)} disabled={restaurantBusy}>
                      Rimuovi
                    </button>
                  </div>
                ))}
                {restaurants.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessun ristorante registrato ancora</span>}
              </div>
              <div className="settings-link-section">
                <form className="settings-pair-row" onSubmit={handleAddRestaurant}>
                  <input
                    type="text"
                    className="settings-link-input"
                    placeholder={`Nome del locale (come lo detti a ${APP.nome})`}
                    value={newRestaurantName}
                    onChange={(e) => setNewRestaurantName(e.target.value)}
                  />
                  <input
                    type="tel"
                    className="settings-link-input"
                    placeholder="Telefono del locale (es. 06 1234567)"
                    value={newRestaurantPhone}
                    onChange={(e) => setNewRestaurantPhone(e.target.value)}
                  />
                  <div className="settings-pair-inline">
                    <input
                      type="url"
                      className="settings-link-input"
                      placeholder="Link Restoo (facoltativo)"
                      value={newRestaurantUrl}
                      onChange={(e) => setNewRestaurantUrl(e.target.value)}
                    />
                    <button type="submit" className="settings-backup-btn" disabled={restaurantBusy || !newRestaurantName.trim() || (!newRestaurantUrl.trim() && !newRestaurantPhone.trim())}>
                      Aggiungi
                    </button>
                  </div>
                </form>
                {restaurantError && <span className="settings-error">{restaurantError}</span>}
              </div>
            </div>
            )}
          </div>
        </div>
        <div className="settings-cat" hidden={!searching && cat !== "dati"}>
          <div className="grid">
            <div className="card c6" id="card-settings-tips">
              <div className="card-head">
                <h3 className="card-title"><IconSparkles className="settings-title-icon" aria-hidden="true" />Trucchi</h3>
                <button type="button" className="refresh-btn" onClick={() => setTipsOpen((v) => !v)}>
                  {tipsOpen ? "chiudi" : "apri"}
                </button>
              </div>
              {/* Chiusa di default: è un promemoria, non qualcosa da rileggere
                  ogni volta che si aprono le impostazioni. */}
              {tipsOpen && <div className="settings-tips">
                <div><b>Nella barra di cattura</b> — «Ho speso 12 euro di pizza», «Pesato 82,4», «A pranzo ho mangiato…», «Appuntamento giovedì alle 18 dal dentista», «Devo dare 20 euro a Marco», «Compra latte, uova» (dritto in lista), e le domande con il punto interrogativo («Quanto ho speso questo mese?»).</div>
                <div><b>Sul telefono</b> — tira giù dalla cima per aggiornare; usa la barra in basso (Oggi, Corpo, Soldi, Task, Altro); tocca il cerchietto ✓ per chiudere un task; 💧 nel saluto per un bicchiere in più.</div>
                <div><b>Da tastiera</b> — ⌘K cerca, ⌘N nuova cattura, ⌘1–4 Oggi, Corpo, Soldi e Task, ⌘, queste impostazioni.</div>
                <div><b>Su Telegram</b> — /oggi, /umore, /peso 82,4, /settimana, /spesa (e «/spesa latte, uova» per aggiungere).</div>
                <div><b>Nelle note dei task</b> — le righe che iniziano con «- » diventano caselle da spuntare.</div>
              </div>}
            </div>

            <div className="card c6" id="card-settings-backup">
              <div className="card-head"><h3 className="card-title"><IconDatabase className="settings-title-icon" aria-hidden="true" />Dati</h3></div>
              <div className="settings-note-list">
                <div className="settings-note">
                  <span className="settings-note-label">Backup manuale</span>
                  <span className="settings-note-body">Scarica una copia completa di tutti i tuoi dati in un file, per tranquillità.</span>
                </div>
              </div>
              <a
                href="/api/backup"
                className="settings-backup-btn"
                onClick={() => {
                  const when = new Date().toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
                  setLastBackup(when);
                  try { localStorage.setItem(BACKUP_KEY, when); } catch {}
                }}
              >
                ⬇ Scarica backup
              </a>
              {/* Quando è stato scaricato l'ultimo backup: segnato qui sul
                  telefono al tocco (localStorage), non sul server — serve solo
                  a ricordarsene, non è un dato da sincronizzare. */}
              {lastBackup && <span className="settings-note-body">Ultimo scaricato: {lastBackup}</span>}

              {dbSize?.mb != null && (
                <div className="settings-note" style={{ marginTop: "10px" }}>
                  <span className="settings-note-label">
                    Spazio Supabase — {dbSize.mb} / {dbSize.limitMb} MB
                  </span>
                  <span className="settings-note-body" style={dbSize.mb / dbSize.limitMb > 0.8 ? { color: "var(--orange)" } : undefined}>
                    {dbSize.mb / dbSize.limitMb > 0.8
                      ? "Ti stai avvicinando al limite del piano gratuito."
                      : "Ampio margine sul piano gratuito."}
                  </span>
                </div>
              )}

              {voiceMemoryUsage && (
                <div className="settings-note" style={{ marginTop: "10px" }}>
                  <span className="settings-note-label">
                    Voce (ElevenLabs) — {voiceMemoryUsage.voiceCharacters} / {voiceMemoryUsage.voiceCap} caratteri questo mese
                  </span>
                  <span
                    className="settings-note-body"
                    style={voiceMemoryUsage.voiceCharacters / voiceMemoryUsage.voiceCap > 0.8 ? { color: "var(--orange)" } : undefined}
                  >
                    {voiceMemoryUsage.voiceCharacters / voiceMemoryUsage.voiceCap > 0.8
                      ? "Vicino al tetto mensile — oltre, la voce passa in automatico a quella di sistema."
                      : "Sotto il tetto del piano gratuito, si azzera a inizio mese."}
                  </span>
                  <span className="settings-note-label" style={{ marginTop: "8px", display: "block" }}>
                    Memoria (Honcho) — ${voiceMemoryUsage.honchoUsd.toFixed(3)} / ${voiceMemoryUsage.honchoCap} spesi in totale
                  </span>
                  <span
                    className="settings-note-body"
                    style={voiceMemoryUsage.honchoUsd / voiceMemoryUsage.honchoCap > 0.8 ? { color: "var(--orange)" } : undefined}
                  >
                    {voiceMemoryUsage.honchoUsd / voiceMemoryUsage.honchoCap > 0.8
                      ? `Vicino al tetto a vita — oltre, ${APP.nome} smette di imparare cose nuove.`
                      : "Credito a vita, mai rinnovato — a questo ritmo dura anni."}
                  </span>
                </div>
              )}

              {apiCosts && apiCosts.calls.length > 0 && (
                <div className="settings-note" style={{ marginTop: "10px" }}>
                  <span
                    className="sport-round-toggle"
                    role="button"
                    tabIndex={0}
                    aria-expanded={showApiCosts}
                    onClick={() => setShowApiCosts((s) => !s)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowApiCosts((s) => !s); } }}
                  >
                    {showApiCosts ? "▾" : "▸"} Chiamate al modello con ricerca web — ${apiCosts.totalUsd.toFixed(3)} stimati (ultime {apiCosts.calls.length})
                  </span>
                  {showApiCosts && (
                    <div className="sport-round-list" style={{ marginTop: "8px" }}>
                      {apiCosts.calls.map((c, i) => (
                        <div className="sport-round-row" key={i}>
                          <span className="sport-round-date">
                            {new Date(c.createdAt).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="sport-round-teams">
                            {c.kind} — {c.webSearches} ricerch{c.webSearches === 1 ? "a" : "e"}, ${c.costUsd.toFixed(4)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="settings-restore">
                <label className="settings-backup-btn settings-restore-pick">
                  ⬆ Ripristina da un file
                  <input type="file" accept="application/json,.json" onChange={handleRestoreFilePicked} hidden disabled={restoreStep === "restoring"} />
                </label>

                {restoreStep === "pending" && restorePreview && (
                  <div className="settings-restore-confirm" role="alertdialog">
                    <p className="settings-restore-warning">
                      ⚠️ Questo <b>sostituisce tutti i dati attuali</b> con quelli del file — non li aggiunge, li cancella e li rimette com'erano nel backup. Non si può annullare.
                    </p>
                    <ul className="settings-restore-counts">
                      {Object.entries(restorePreview.counts).map(([label, n]) => (
                        <li key={label}><span>{label}</span><span>{n}</span></li>
                      ))}
                    </ul>
                    <div className="settings-restore-actions">
                      <button type="button" className="settings-backup-btn" onClick={cancelRestore}>Annulla</button>
                      <button type="button" className="settings-restore-confirm-btn" onClick={confirmRestore}>Sì, sostituisci tutto</button>
                    </div>
                  </div>
                )}
                {restoreStep === "restoring" && <span className="settings-note-body">Ripristino in corso…</span>}
                {restoreStep === "done" && (
                  <span className="settings-note-body settings-restore-done">
                    ✓ Ripristinato — {Object.entries(restoreResult || {}).filter(([, n]) => n > 0).map(([t, n]) => `${n} ${t}`).join(", ") || "backup vuoto"}.
                  </span>
                )}
                {restoreStep === "error" && (
                  <div className="settings-restore-confirm">
                    <span className="settings-note-body" style={{ color: "var(--red)" }}>{restoreError}</span>
                    <button type="button" className="settings-backup-btn" onClick={cancelRestore}>Chiudi</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
