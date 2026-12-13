"use client";

import DietaSpesa from "./DietaSpesa";
import { useEffect, useRef, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { fileToCompressedImage } from "@/lib/clientImage";
import { getTodayKey, getCurrentHour, getHourOf } from "@/lib/date";
import { fasciaDiOra, pastiFrequenti } from "@/lib/pastiFrequenti";
import { faseDelGiorno, prossimoPastoDaFare } from "@/lib/homeFase";
import { weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { settimanaCibo, fraseSettimana } from "@/lib/settimanaCibo";
import { IconFork, IconCamera } from "./icons";
import Ico from "./Ico";
import SceltaPasto from "./SceltaPasto";
import ContaSu from "./ContaSu";
import { partiPasto, scelteComplete, testoDelPasto } from "@/lib/dietaScelte";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { avvisaNonSalvato } from "@/lib/avviso";
import { useDueTocchi } from "@/lib/dueTocchi";
import { haFunzione } from "@/lib/app";
import { fasciaPasto } from "@/lib/fasciaPasto";
import { pulisciCodice, scalaPerGrammi } from "@/lib/codiceBarre";

// La fascia di ogni pasto (colore della barra e riga del Diario): dal pasto della dieta se c'è, altrimenti dall'ora (lib/fasciaPasto.js).
const mealBand = fasciaPasto;

// Modifichi un macro → le calorie si ricalcolano con la formula, all'istante,
// senza chiamate. Modifichi le calorie → il modello ridistribuisce i macro,
// ma solo a digitazione conclusa (Parte 5.5).
export default function CardNutrizione({ active }) {
  const [meals, setMeals] = useState([]);
  const [calorieGoal, setCalorieGoal] = useState(0);
  const [macroTargets, setMacroTargets] = useState(null);
  const [vacation, setVacation] = useState({ active: false, until: null });
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalValue, setGoalValue] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [suggestError, setSuggestError] = useState(null);
  const [addingSuggestion, setAddingSuggestion] = useState(false);
  // Algoritmo Svuota-Frigo: stessa forma di suggesting/suggestion sopra,
  // stato a parte perché sono due proposte indipendenti (puoi avere
  // aperte entrambe, o chiudere una senza perdere l'altra).
  const [fridgeLoading, setFridgeLoading] = useState(false);
  const [fridgeRecipe, setFridgeRecipe] = useState(null);
  const [fridgeError, setFridgeError] = useState(null);
  const [addingFridgeRecipe, setAddingFridgeRecipe] = useState(false);
  const [addingMeal, setAddingMeal] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState(null);
  const [scannedMeal, setScannedMeal] = useState(null);
  const [registeringScan, setRegisteringScan] = useState(false);
  // Codice a barre (Open Food Facts, gratis) e "Copia i pasti di ieri"
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeError, setBarcodeError] = useState(null);
  const [barcodePer100, setBarcodePer100] = useState(null);
  const [barcodeGrams, setBarcodeGrams] = useState(100);
  const [camActive, setCamActive] = useState(false);
  const [canDetectBarcode, setCanDetectBarcode] = useState(false);
  const [copyingYesterday, setCopyingYesterday] = useState(false);
  const [copyMsg, setCopyMsg] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  // Tre viste, una alla volta: Oggi (cosa hai mangiato), Dieta (il piano), Spesa (la lista). Si ricorda l'ultima aperta.
  const [vista, setVista] = useState("oggi");
  // nuova struttura (5 dic 2026, uguale al prototipo): il Diario con l'anello delle calorie, la settimana e i pasti per fascia
  // (una riga per Colazione, Pranzo, Merenda, Cena: un tocco apre i pasti di quella fascia). Il resto resta, più in basso.
  const s2 = haFunzione("struttura2");
  const [fasciaAperta, setFasciaAperta] = useState(null);
  useEffect(() => {
    try { const s = localStorage.getItem("jarvis:cibo-vista"); if (s === "dieta" || s === "spesa") setVista(s); } catch {}
  }, []);
  function scegliVista(v) {
    setVista(v);
    try { localStorage.setItem("jarvis:cibo-vista", v); } catch {}
  }
  // sul computer l'elenco a sinistra (ScreenCibo.js) sceglie la vista: arriva con questo evento
  useEffect(() => {
    const on = (e) => { if (["oggi", "dieta", "spesa"].includes(e.detail)) setVista(e.detail); };
    window.addEventListener("jarvis:cibo-vista", on);
    return () => window.removeEventListener("jarvis:cibo-vista", on);
  }, []);
  const [dietaProf, setDietaProf] = useState({ dieta: null, gym: null });
  // gli ultimi giorni (stessa lettura condivisa della Panoramica), per la riga "La settimana"
  const [righeSett, setRigheSett] = useState([]);
  useAutoRefresh(() => { cachedFetch("/api/health", { ttlMs: 5 * 60 * 1000 }).then((d) => setRigheSett(d?.rows || [])).catch(() => {}); }, 5 * 60 * 1000, active);
  const [segnando, setSegnando] = useState(false);
  const seenSuggestionsRef = useRef([]);
  const debounceRef = useRef(null);
  // quale pasto è aperto ADESSO: la risposta del ricalcolo arriva dopo, e non deve riempire il riquadro di un altro pasto
  const apertoRef = useRef(null);
  apertoRef.current = editingId;
  const fileInputRef = useRef(null);
  const mountedRef = useRef(true);
  const camTokenRef = useRef(0);

  useAutoRefresh(load, 90000, active);
  useEffect(() => {
    mountedRef.current = true;
    setCanDetectBarcode(typeof window !== "undefined" && "BarcodeDetector" in window);
    return () => {
      mountedRef.current = false;
      camTokenRef.current += 1;
      clearTimeout(debounceRef.current);
      if (scanLoopRef.current) cancelAnimationFrame(scanLoopRef.current);
      streamRef.current?.getTracks?.().forEach((t) => t.stop());
    };
  }, []);

  // Ricette preferite salvate (item 29): a differenza dei "Recenti" (gli
  // ultimi 30 giorni, senza doppioni), questi sono scelti a mano con la
  // stellina e restano finché non li togli tu — letti piano (10 min, non
  // cambiano da un giro all'altro) dal profilo intero (savedRecipes non
  // è nelle colonne leggere, vedi lib/store.js).
  const [savedRecipes, setSavedRecipes] = useState([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [addingFavorite, setAddingFavorite] = useState(null);
  const [savingFavorite, setSavingFavorite] = useState(null);
  useAutoRefresh(() => {
    cachedFetch("/api/profile", { ttlMs: 10 * 60 * 1000 }).then((d) => { setSavedRecipes(d.profile?.savedRecipes || []); setDietaProf({ dieta: d.profile?.dietPlan || null, gym: d.profile?.gymSchedule || null }); }).catch(() => {});
  }, 10 * 60 * 1000, active);

  function isFavorite(meal) {
    const key = (meal.name || "").trim().toLowerCase();
    return savedRecipes.some((r) => (r.name || "").trim().toLowerCase() === key);
  }
  async function toggleFavorite(meal) {
    const key = (meal.name || "").trim().toLowerCase();
    if (!key || savingFavorite) return;
    setSavingFavorite(key);
    const already = isFavorite(meal);
    // il cambio si rifà sulle ricette appena rilette (lib/profiloSalva.js): una ricetta salvata da un altro dispositivo non si perde
    const cambia = (lista) => {
      const l = Array.isArray(lista) ? lista : [];
      const senza = l.filter((r) => (r.name || "").trim().toLowerCase() !== key);
      return already ? senza : [...senza, { name: meal.name, calories: meal.calories, protein: meal.protein, carbs: meal.carbs, fat: meal.fat }];
    };
    setSavedRecipes(cambia(savedRecipes));
    try {
      setSavedRecipes(await salvaCampoProfilo("savedRecipes", cambia));
    } catch {
      setSavedRecipes(savedRecipes);
      avvisaNonSalvato("la ricetta preferita");
    } finally {
      setSavingFavorite(null);
    }
  }
  async function removeFavorite(name) {
    const key = (name || "").trim().toLowerCase();
    const prev = savedRecipes;
    const cambia = (lista) => (Array.isArray(lista) ? lista : []).filter((r) => (r.name || "").trim().toLowerCase() !== key);
    setSavedRecipes(cambia(savedRecipes));
    salvaCampoProfilo("savedRecipes", cambia)
      .then((nuove) => setSavedRecipes(nuove))
      .catch(() => { setSavedRecipes(prev); avvisaNonSalvato("la ricetta tolta"); });
  }
  async function addFavorite(item) {
    if (addingFavorite) return;
    setAddingFavorite(item.name);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: item.name, macros: { calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat } }),
      });
      if (!res.ok) {
        avvisaNonSalvato("il pasto");
        return;
      }
      const data = await res.json();
      setMeals(data.meals || []);
      setShowFavorites(false);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto"); // senza rete fetch lancia: prima non succedeva niente
    } finally {
      setAddingFavorite(null);
    }
  }

  async function load() {
    const data = await cachedFetch("/api/nutrition");
    setMeals(data.meals || []);
    setCalorieGoal(data.calorieGoal || 0);
    setMacroTargets(data.macroTargets || null);
    setVacation({ active: Boolean(data.vacationMode), until: data.vacationUntil || null });
  }

  // Scaduta da sola se è passata la data scelta — niente da spegnere a
  // mano il giorno dopo il rientro.
  const vacationActive = vacation.active && (!vacation.until || vacation.until >= getTodayKey());

  async function handleSubmit(e) {
    e.preventDefault();
    const desc = description.trim();
    if (!desc || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: desc }),
      });
      if (!res.ok) {
        avvisaNonSalvato("il pasto");
        return;
      }
      const data = await res.json();
      setMeals(data.meals || []);
      setDescription("");
      setAddingMeal(false);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto");
    } finally {
      setSubmitting(false);
    }
  }

  // Legge una foto del piatto — non registra niente da sola: nome e macro
  // restano in revisione finché non premi "Registra" (Parte 6, un pulsante,
  // mai un caricamento automatico).
  function stopBarcodeCam() {
    if (scanLoopRef.current) { cancelAnimationFrame(scanLoopRef.current); scanLoopRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    setCamActive(false);
  }

  async function lookupBarcode(rawCode) {
    const code = pulisciCodice(rawCode);
    if (!code) { setBarcodeError("Inserisci un codice a barre valido (8-14 cifre)."); return; }
    setBarcodeLoading(true);
    setBarcodeError(null);
    stopBarcodeCam();
    try {
      const res = await fetch(`/api/nutrition/barcode?code=${encodeURIComponent(code)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "prodotto non trovato");
      const p = data.prodotto;
      setBarcodePer100(p.per100g);
      setBarcodeGrams(p.grammi);
      setScannedMeal({ name: p.name, calories: p.calories, protein: p.protein, carbs: p.carbs, fat: p.fat });
      setBarcodeOpen(false);
      setBarcodeInput("");
    } catch (err) {
      setBarcodeError(err.message || "Prodotto non trovato.");
    } finally {
      setBarcodeLoading(false);
    }
  }

  async function startBarcodeCam() {
    if (!navigator.mediaDevices?.getUserMedia || !("BarcodeDetector" in window)) {
      setBarcodeError("Scanner fotocamera non disponibile qui: scrivi il codice qui sopra.");
      return;
    }
    stopBarcodeCam();
    const token = ++camTokenRef.current;
    setBarcodeError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (!mountedRef.current || camTokenRef.current !== token) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setCamActive(true);
      const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
      const tick = async () => {
        if (!streamRef.current) return;
        const vid = videoRef.current;
        if (vid && vid.readyState >= 2) {
          try {
            const codes = await detector.detect(vid);
            if (codes?.length && codes[0].rawValue) { lookupBarcode(codes[0].rawValue); return; }
          } catch {}
        }
        scanLoopRef.current = requestAnimationFrame(tick);
      };
      setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play().catch(() => {});
        }
        scanLoopRef.current = requestAnimationFrame(tick);
      }, 60);
    } catch {
      setBarcodeError("Permesso fotocamera negato o non disponibile.");
      stopBarcodeCam();
    }
  }

  function aggiornaGrammiBarcode(nuoviGrammi) {
    setBarcodeGrams(nuoviGrammi);
    const scalato = scalaPerGrammi(barcodePer100, nuoviGrammi);
    if (scalato) setScannedMeal((m) => (m ? { ...m, calories: scalato.calories, protein: scalato.protein, carbs: scalato.carbs, fat: scalato.fat } : m));
  }

  async function handleCopyYesterday() {
    if (copyingYesterday) return;
    setCopyingYesterday(true);
    setCopyMsg(null);
    try {
      const res = await fetch("/api/nutrition/copy-yesterday", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "copia fallita");
      if (Array.isArray(data.meals)) setMeals(data.meals);
      if (data.copied > 0) {
        setCopyMsg(`Copiati ${data.copied} ${data.copied === 1 ? "pasto" : "pasti"} da ieri.`);
        notifyCapture();
      } else {
        setCopyMsg(data.message || "Nessun pasto nuovo da copiare.");
      }
      setTimeout(() => setCopyMsg(null), 4000);
    } catch {
      avvisaNonSalvato("i pasti di ieri");
    } finally {
      setCopyingYesterday(false);
    }
  }

  async function handleScanFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanning(true);
    setScanError(null);
    setScannedMeal(null);
    setBarcodePer100(null);
    try {
      const { base64, mediaType } = await fileToCompressedImage(file);
      const res = await fetch("/api/nutrition/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mediaType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "lettura fallita");
      setScannedMeal(data);
    } catch (err) {
      setScanError(err.message);
    } finally {
      setScanning(false);
    }
  }

  function updateScannedMeal(patch) {
    setScannedMeal((prev) => ({ ...prev, ...patch }));
  }

  async function handleRegisterScanned() {
    if (!scannedMeal || registeringScan) return;
    setRegisteringScan(true);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: scannedMeal.name,
          macros: {
            calories: scannedMeal.calories,
            protein: scannedMeal.protein,
            carbs: scannedMeal.carbs,
            fat: scannedMeal.fat,
          },
        }),
      });
      if (!res.ok) {
        avvisaNonSalvato("il pasto");
        return;
      }
      const data = await res.json();
      setMeals(data.meals || []);
      setScannedMeal(null);
      setBarcodePer100(null);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto");
    } finally {
      setRegisteringScan(false);
    }
  }

  // Un pasto concreto che stia nelle calorie rimaste oggi — parte solo dal
  // clic (Parte 6), mai da sola. Il suggerimento resta lì finché non lo
  // aggiungi o non ne chiedi un altro: un clic sbagliato non registra niente.
  async function handleSuggest() {
    setSuggesting(true);
    setSuggestError(null);
    setSuggestion(null);
    try {
      const res = await fetch("/api/nutrition/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ excludeNames: seenSuggestionsRef.current }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "richiesta fallita");
      setSuggestion(data);
      seenSuggestionsRef.current = [...seenSuggestionsRef.current, data.suggestion];
    } catch (e) {
      setSuggestError(e.message);
    } finally {
      setSuggesting(false);
    }
  }

  // Algoritmo Svuota-Frigo: "fammi una ricetta con quello che ho in
  // frigo" — parte solo dal tocco, mai da sola. La "dispensa" (cosa hai
  // già) la calcola il server dalla lista della spesa (item con "ce
  // l'ho"/"ne ho un po'"), non serve mandarla da qui.
  async function handleFridgeRecipe() {
    setFridgeLoading(true);
    setFridgeError(null);
    setFridgeRecipe(null);
    try {
      const res = await fetch("/api/nutrition/fridge-recipe", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "richiesta fallita");
      setFridgeRecipe(data);
    } catch (e) {
      setFridgeError(e.message);
    } finally {
      setFridgeLoading(false);
    }
  }

  async function handleAddFridgeRecipe() {
    if (!fridgeRecipe || addingFridgeRecipe) return;
    setAddingFridgeRecipe(true);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: fridgeRecipe.title,
          macros: { calories: fridgeRecipe.calories, protein: fridgeRecipe.protein, carbs: fridgeRecipe.carbs, fat: fridgeRecipe.fat },
        }),
      });
      if (!res.ok) {
        avvisaNonSalvato("il pasto");
        return;
      }
      const data = await res.json();
      setMeals(data.meals || []);
      setFridgeRecipe(null);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto");
    } finally {
      setAddingFridgeRecipe(false);
    }
  }

  // "Recenti": i pasti degli ultimi 30 giorni (dalla stessa lettura di
  // Salute, a richiesta — un tocco, non al caricamento), senza doppioni,
  // con le loro calorie già stimate. Ritoccarne uno lo registra con
  // quelle macro: niente modello, istantaneo. Per chi mangia spesso le
  // stesse cose.
  const [recent, setRecent] = useState(null); // null = chiuso, [] = aperto
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [addingRecent, setAddingRecent] = useState(null);
  async function toggleRecent() {
    if (recent) { setRecent(null); return; }
    setLoadingRecent(true);
    try {
      const data = await cachedFetch("/api/health");
      const seen = new Set(meals.map((m) => (m.name || "").trim().toLowerCase()));
      const list = [];
      for (const row of data.rows || []) {
        for (const m of row.meals || []) {
          const key = (m.name || "").trim().toLowerCase();
          if (!key || seen.has(key) || m.calories == null) continue;
          seen.add(key);
          list.push({ name: m.name, calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat });
          if (list.length >= 8) break;
        }
        if (list.length >= 8) break;
      }
      setRecent(list);
    } catch {
      setRecent([]);
    } finally {
      setLoadingRecent(false);
    }
  }
  async function addRecent(item) {
    if (addingRecent) return;
    setAddingRecent(item.name);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: item.name, macros: { calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat } }),
      });
      if (!res.ok) {
        avvisaNonSalvato("il pasto");
        return;
      }
      const data = await res.json();
      setMeals(data.meals || []);
      setRecent(null);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto");
    } finally {
      setAddingRecent(null);
    }
  }

  async function handleAddSuggestion() {
    if (!suggestion || addingSuggestion) return;
    setAddingSuggestion(true);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: suggestion.suggestion,
          macros: { calories: suggestion.calories, protein: suggestion.protein, carbs: suggestion.carbs, fat: suggestion.fat },
        }),
      });
      if (!res.ok) {
        avvisaNonSalvato("il pasto");
        return;
      }
      const data = await res.json();
      setMeals(data.meals || []);
      setSuggestion(null);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto");
    } finally {
      setAddingSuggestion(false);
    }
  }

  // Il prossimo pasto della dieta si segna con un tocco (stessa chiamata della vista Dieta: la stima tiene conto del piano).
  const [scelteDieta, setScelteDieta] = useState({});
  async function segnaDieta(pasto) {
    if (!pasto || segnando) return;
    setSegnando(true);
    try {
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: testoDelPasto(pasto.testo, scelteDieta[pasto.chiave], pasto.chiave), dietTotalKcal: dietaProf.dieta?.target?.kcal, dietMealKey: pasto.chiave }),
      });
      if (!res.ok) { avvisaNonSalvato("il pasto"); return; }
      const data = await res.json();
      setMeals(data.meals || []);
      notifyCapture();
    } catch {
      avvisaNonSalvato("il pasto");
    } finally {
      setSegnando(false);
    }
  }

  function openEdit(meal) {
    setEditingId(meal.id);
    // ?? "": un campo controllato non accetta null (React lo tratta come
    // "non controllato" e avvisa) — e un pasto senza stima ha null.
    setEditValues({ calories: meal.calories ?? "", protein: meal.protein ?? "", carbs: meal.carbs ?? "", fat: meal.fat ?? "" });
  }

  async function patchMeal(id, patch) {
    const res = await fetch(`/api/nutrition/meals/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);
    if (!res?.ok) { avvisaNonSalvato("la modifica al pasto"); return; }
    const data = await res.json();
    if (data.meals) setMeals(data.meals);
  }

  function openGoalEdit() {
    setGoalValue(String(calorieGoal || ""));
    setEditingGoal(true);
  }

  async function commitGoal() {
    setEditingGoal(false);
    const num = Number(goalValue);
    if (!Number.isFinite(num) || num <= 0 || num === calorieGoal) return;
    const previous = calorieGoal;
    setCalorieGoal(num);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calorieGoal: num }),
    }).catch(() => null);
    if (!res?.ok) { setCalorieGoal(previous); avvisaNonSalvato("l'obiettivo di calorie"); }
  }

  // Ottimistico: il pasto sparisce dalla lista subito, la cancellazione
  // vera parte in background — prima si aspettava tutto il giro di rete
  // (richiesta + lettura della risposta) solo per vedere sparire una riga.
  // Se la scrittura fallisse, il prossimo giro di useAutoRefresh (90s)
  // rimette il pasto al suo posto da solo.
  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  function removeMeal(id, name, e) {
    e.stopPropagation();
    if (!dueTocchi.chiedi(`pasto-${id}`)) return;
    if (editingId === id) setEditingId(null);
    const prima = meals;
    setMeals((prev) => prev.filter((m) => m.id !== id));
    // se il server non lo cancella, il pasto torna subito (non fra 90 secondi) e lo si dice
    fetch(`/api/nutrition/meals/${id}`, { method: "DELETE" })
      .then((r) => { if (!r.ok) throw new Error("fallito"); })
      .catch(() => { setMeals(prima); avvisaNonSalvato("il pasto tolto"); });
  }

  function handleMacroChange(field, value) {
    const num = value === "" ? 0 : Number(value);
    setEditValues((prev) => {
      const next = { ...prev, [field]: num };
      next.calories = Math.round(next.protein * 4 + next.carbs * 4 + next.fat * 9);
      return next;
    });
  }

  function commitMacroChange() {
    if (!editingId || !editValues) return;
    // Un campo lasciato vuoto resta "nessun valore" (null), non una
    // stringa vuota salvata come se fosse un numero.
    const clean = Object.fromEntries(Object.entries(editValues).map(([k, v]) => [k, v === "" ? null : v]));
    patchMeal(editingId, { ...clean, estimated: false });
  }

  function handleCaloriesChange(value) {
    const num = value === "" ? 0 : Number(value);
    setEditValues((prev) => ({ ...prev, calories: num }));
    clearTimeout(debounceRef.current);
    const mealId = editingId;
    debounceRef.current = setTimeout(async () => {
      const res = await fetch("/api/nutrition/redistribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mealId, calories: num }),
      }).catch(() => null);
      if (!res?.ok) { avvisaNonSalvato("le calorie del pasto"); return; }
      const data = await res.json();
      if (data.meal && apertoRef.current === mealId) {
        setEditValues({
          calories: data.meal.calories,
          protein: data.meal.protein,
          carbs: data.meal.carbs,
          fat: data.meal.fat,
        });
      }
      if (data.meals) setMeals(data.meals);
    }, 700);
  }

  const totals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + (m.calories || 0),
      protein: acc.protein + (m.protein || 0),
      carbs: acc.carbs + (m.carbs || 0),
      fat: acc.fat + (m.fat || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  // la riga di un pasto (tocco = modifica, stella = preferito, × = cancella): nell'elenco di oggi e dentro le fasce del Diario
  const rigaPasto = (m) => (
          <div key={m.id}>
            <div
              className={`meal-row meal-row-${mealBand(m)}`}
              role="button"
              tabIndex={0}
              onClick={() => (editingId === m.id ? setEditingId(null) : openEdit(m))}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); editingId === m.id ? setEditingId(null) : openEdit(m); } }}
            >
              <span className="meal-time">
                {new Date(m.time).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="meal-name">{m.name}</span>
              {/* Fuori dal nome, non dentro: il nome si tronca coi puntini e
                  l'etichetta, che stava in coda, spariva con lui su ogni
                  nome un po' lungo (sul telefono: sempre). */}
              {m.estimated && <span className="meal-estimated">stima</span>}
              <span className="meal-kcal" title={m.calories == null ? "Calorie non stimate — tocca il pasto per scriverle" : undefined}>
                {m.calories == null ? "—" : m.calories} kcal
              </span>
              {m.calories != null && (
                <button
                  type="button"
                  className={`meal-favorite${isFavorite(m) ? " active" : ""}`}
                  onClick={(e) => { e.stopPropagation(); toggleFavorite(m); }}
                  aria-label={isFavorite(m) ? "Togli dai preferiti" : "Salva tra i preferiti"}
                  title={isFavorite(m) ? "Togli dai preferiti" : "Salva tra i preferiti"}
                  disabled={savingFavorite === (m.name || "").trim().toLowerCase()}
                >
                  {isFavorite(m) ? "★" : "☆"}
                </button>
              )}
              <button type="button" className={`meal-remove${dueTocchi.armato === `pasto-${m.id}` ? " in-conferma" : ""}`} onClick={(e) => removeMeal(m.id, m.name, e)} aria-label={dueTocchi.armato === `pasto-${m.id}` ? "Tocca di nuovo per togliere" : "Rimuovi pasto"} title="Rimuovi pasto">{dueTocchi.armato === `pasto-${m.id}` ? "Togli?" : "✕"}</button>
            </div>
            {editingId === m.id && editValues && (
              <div className="meal-edit">
                <label>Kcal<input type="number" value={editValues.calories} onChange={(e) => handleCaloriesChange(e.target.value)} /></label>
                <label>Prot.<input type="number" value={editValues.protein} onChange={(e) => handleMacroChange("protein", e.target.value)} onBlur={commitMacroChange} /></label>
                <label>Carb.<input type="number" value={editValues.carbs} onChange={(e) => handleMacroChange("carbs", e.target.value)} onBlur={commitMacroChange} /></label>
                <label>Grassi<input type="number" value={editValues.fat} onChange={(e) => handleMacroChange("fat", e.target.value)} onBlur={commitMacroChange} /></label>
              </div>
            )}
          </div>
);
  const FASCE_PASTI = [["colazione", "Colazione"], ["pranzo", "Pranzo"], ["spuntino", "Merenda"], ["cena", "Cena"]];
  const percKcal = calorieGoal > 0 ? Math.min(1, totals.calories / calorieGoal) : 0;

  return (
    <div className={`card c4${s2 ? " cb-s2" : ""}`} id="card-nutrizione">
      {!s2 && (
        <div className="card-head">
          <h3 className="card-title"><IconFork />Cibo</h3>
        </div>
      )}
      <div className="cb-viste" role="tablist" aria-label="Cibo">
        {[["oggi", s2 ? "Diario" : "Oggi"], ["dieta", "Dieta"], ["spesa", "Spesa"]].map(([id, nome]) => (
          <button key={id} type="button" role="tab" aria-selected={vista === id} className={vista === id ? "on" : ""} onClick={() => scegliVista(id)}>{nome}</button>
        ))}
      </div>
      {vista !== "oggi" ? <DietaSpesa active={active} vista={vista} /> : (<>
      {s2 && (
        <div className="cb2-anello-scheda">
          <svg className="cb2-anello" viewBox="0 0 80 80" role="img" aria-label={`${totals.calories} kcal mangiate${calorieGoal > 0 ? ` su ${calorieGoal}` : ""}`}>
            <circle cx="40" cy="40" r="33" className="cb2-anello-fondo" />
            {percKcal > 0 && <circle cx="40" cy="40" r="33" className={`cb2-anello-pieno${totals.calories > calorieGoal && calorieGoal > 0 ? " sopra" : ""}`} strokeDasharray={`${(percKcal * 2 * Math.PI * 33).toFixed(1)} 999`} transform="rotate(-90 40 40)" />}
            <text x="40" y="40" textAnchor="middle" className="cb2-anello-num privacy-sensitive">{Math.round(totals.calories).toLocaleString("it-IT")}</text>
            <text x="40" y="54" textAnchor="middle" className="cb2-anello-et">kcal</text>
          </svg>
          <div className="cb2-anello-testi">
            <b>{vacationActive ? "Modalità vacanza" : "Obiettivo giornaliero"}</b>
            {editingGoal ? (
              <input type="number" className="kcal-goal-input" autoFocus value={goalValue} onChange={(e) => setGoalValue(e.target.value)} onBlur={commitGoal} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} aria-label="Obiettivo di calorie" />
            ) : (
              <button type="button" className="cb2-obiettivo privacy-sensitive" onClick={openGoalEdit} title="Cambia obiettivo giornaliero">
                {calorieGoal > 0 && !vacationActive
                  ? `${Math.round(totals.calories).toLocaleString("it-IT")} di ${calorieGoal.toLocaleString("it-IT")} kcal — ${totals.calories > calorieGoal ? `${Math.round(totals.calories - calorieGoal).toLocaleString("it-IT")} in più` : `${Math.round(calorieGoal - totals.calories).toLocaleString("it-IT")} rimanenti`}`
                  : calorieGoal > 0 ? `${Math.round(totals.calories).toLocaleString("it-IT")} kcal oggi, nessuna pressione` : "Imposta un obiettivo"}
              </button>
            )}
          </div>
        </div>
      )}
      {s2 && (
        <div className="cb2-fasce">
          {FASCE_PASTI.map(([id, nome]) => {
            const pasti = meals.filter((m) => mealBand(m) === id);
            const kcal = pasti.reduce((t, m) => t + (m.calories || 0), 0);
            const aperta = fasciaAperta === id;
            return (
              <div key={id} className={`cb2-fascia${aperta ? " aperta" : ""}`}>
                <button type="button" className="cb2-fascia-riga" aria-expanded={aperta} onClick={() => setFasciaAperta(aperta ? null : id)} disabled={!pasti.length}>
                  <b>{nome}</b>
                  <span className="cb2-fascia-kcal privacy-sensitive">{pasti.length ? `${Math.round(kcal).toLocaleString("it-IT")} kcal` : "—"}</span>
                  {pasti.length > 0 && <svg className="oggi2-freccia" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>}
                </button>
                {aperta && <div className="meal-list cb2-fascia-pasti">{pasti.map(rigaPasto)}</div>}
              </div>
            );
          })}
        </div>
      )}
      {s2 && <div className="cb-idee-et cb2-aggiungi-et">Aggiungi un pasto</div>}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleScanFile}
      />
      {/* Registrare un pasto: sempre a portata, non dietro un "+ nuovo". Scrivi cosa hai mangiato, oppure fotografa il piatto. */}
      <form onSubmit={handleSubmit} className="cb-aggiungi">
        <input
          type="text"
          placeholder="Cosa hai mangiato?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={submitting}
          aria-label="Descrivi un pasto"
        />
        <button type="button" className="cb-foto" onClick={() => fileInputRef.current?.click()} disabled={scanning} aria-label="Stima un pasto da una foto del piatto" title="Stima un pasto da una foto del piatto">
          {scanning ? "Leggo…" : <IconCamera />}
        </button>
        <button
          type="button"
          className={`cb-foto${barcodeOpen ? " on" : ""}`}
          onClick={() => { if (barcodeOpen) { stopBarcodeCam(); setBarcodeOpen(false); } else { setBarcodeOpen(true); setBarcodeError(null); } }}
          aria-expanded={barcodeOpen}
          aria-label="Cerca un prodotto per codice a barre"
          title="Codice a barre (Open Food Facts, gratis)"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5v14M7 5v14M11 5v14M15 5v14M18 5v14M21 5v14" />
          </svg>
        </button>
        <button type="submit" className="cb-invia" disabled={submitting || !description.trim()} aria-label="Aggiungi il pasto">{submitting ? "…" : "+"}</button>
      </form>
      <div className="cb-rapidi">
        <button type="button" className="cb-copia-ieri" onClick={handleCopyYesterday} disabled={copyingYesterday}>
          {copyingYesterday ? "Copio…" : "Copia i pasti di ieri"}
        </button>
        {copyMsg && <span className="cb-rapidi-msg">{copyMsg}</span>}
      </div>
      {barcodeOpen && (
        <div className="cb-barcode-box">
          <div className="cb-barcode-row">
            <input
              type="text"
              inputMode="numeric"
              placeholder="Codice a barre (es. 8000500310427)"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), lookupBarcode(barcodeInput))}
              aria-label="Numero codice a barre"
            />
            <button type="button" className="cb-barcode-go" onClick={() => lookupBarcode(barcodeInput)} disabled={barcodeLoading || !barcodeInput.trim()}>
              {barcodeLoading ? "…" : "Cerca"}
            </button>
            {canDetectBarcode && (
              <button type="button" className="cb-barcode-cam" onClick={camActive ? stopBarcodeCam : startBarcodeCam}>
                {camActive ? "Chiudi" : "Inquadra"}
              </button>
            )}
          </div>
          {camActive && <video ref={videoRef} className="cb-barcode-video" playsInline muted />}
          {barcodeError && <span className="cb-barcode-err">{barcodeError}</span>}
        </div>
      )}
      {/* "Di solito a quest'ora": i pasti che mangi spesso in questa fascia, un tocco per rimetterli (calorie già note, niente attesa) */}
      {!vacationActive && (() => {
        const fascia = fasciaDiOra(getCurrentHour());
        const freq = pastiFrequenti(righeSett, fascia, { oggi: getTodayKey(), oraDi: (t) => getHourOf(new Date(t)), gia: meals.map((m) => m.name) });
        if (!freq.length) return null;
        const nome = { colazione: "colazione", pranzo: "pranzo", spuntino: "merenda", cena: "cena" }[fascia];
        return (
          <div className="cb-freq">
            <span className="cb-freq-et">Di solito a {nome}</span>
            <div className="cb-freq-chips">
              {freq.map((f) => (
                <button key={f.name} type="button" onClick={() => addRecent(f)} disabled={Boolean(addingRecent)}>
                  {addingRecent === f.name ? "Registro…" : f.name}<i>{Math.round(f.calories)} kcal</i>
                </button>
              ))}
            </div>
          </div>
        );
      })()}
      {scanError && <span className="dim" style={{ fontSize: "12px", color: "var(--red)" }}>{scanError}</span>}
      {scannedMeal && (
        <div className="scan-review">
          <div className="scan-review-label">Controlla prima di registrare</div>
          <div className="scan-review-row">
            <input
              type="text"
              value={scannedMeal.name}
              onChange={(e) => updateScannedMeal({ name: e.target.value })}
            />
          </div>
          {barcodePer100 && (
            <div className="cb-barcode-grammi">
              <label>
                Grammi
                <input type="number" min="1" max="2000" value={barcodeGrams} onChange={(e) => aggiornaGrammiBarcode(Number(e.target.value) || 0)} />
              </label>
              {[50, 100, 150].map((g) => (
                <button key={g} type="button" className={barcodeGrams === g ? "on" : ""} onClick={() => aggiornaGrammiBarcode(g)}>{g} g</button>
              ))}
            </div>
          )}
          <div className="meal-edit">
            <label>Kcal<input type="number" value={scannedMeal.calories} onChange={(e) => updateScannedMeal({ calories: Number(e.target.value) || 0 })} /></label>
            <label>Prot.<input type="number" value={scannedMeal.protein} onChange={(e) => updateScannedMeal({ protein: Number(e.target.value) || 0 })} /></label>
            <label>Carb.<input type="number" value={scannedMeal.carbs} onChange={(e) => updateScannedMeal({ carbs: Number(e.target.value) || 0 })} /></label>
            <label>Grassi<input type="number" value={scannedMeal.fat} onChange={(e) => updateScannedMeal({ fat: Number(e.target.value) || 0 })} /></label>
          </div>
          <div className="scan-review-actions">
            <button type="button" onClick={handleRegisterScanned} disabled={registeringScan || !scannedMeal.name.trim()}>
              {registeringScan ? "…" : "Registra pasto"}
            </button>
            <button type="button" className="ghost" onClick={() => { setScannedMeal(null); setBarcodePer100(null); }} disabled={registeringScan}>
              Annulla
            </button>
          </div>
        </div>
      )}

      {vacationActive && (
        <div className="vacation-banner">
          🌴 Modalità vacanza{vacation.until ? ` fino al ${new Date(vacation.until).toLocaleDateString("it-IT", { day: "2-digit", month: "short" })}` : ""} — nessuna pressione sulle calorie
        </div>
      )}
      {/* I numeri, in chiaro: il grande è quello che serve per decidere (quante calorie ancora disponibili, o di quante si è sopra);
          sotto la barra, quante ne hai mangiate e l'obiettivo (toccalo per cambiarlo). In vacanza niente pressione: solo il totale. */}
      {!s2 && (() => {
        const sopra = calorieGoal > 0 && totals.calories > calorieGoal;
        const perc = calorieGoal > 0 ? Math.min(100, Math.round((totals.calories / calorieGoal) * 100)) : 0;
        const obiettivo = editingGoal ? (
          <input type="number" className="kcal-goal-input" autoFocus value={goalValue} onChange={(e) => setGoalValue(e.target.value)} onBlur={commitGoal} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        ) : (
          <button type="button" className="cb-obiettivo" onClick={openGoalEdit} title="Cambia obiettivo giornaliero">{calorieGoal > 0 ? `${calorieGoal.toLocaleString("it-IT")} kcal` : "imposta"}</button>
        );
        return (
          <div className="cb-riepilogo">
            {vacationActive || calorieGoal <= 0 ? (
              <div className="cb-resto"><span className="cb-resto-num">{totals.calories.toLocaleString("it-IT")}</span><span className="cb-resto-et">kcal mangiate oggi</span></div>
            ) : (
              <div className="cb-resto">
                <span className={`cb-resto-num${sopra ? " over" : ""}`}><ContaSu valore={(sopra ? totals.calories - calorieGoal : calorieGoal - totals.calories).toLocaleString("it-IT")} /></span>
                <span className="cb-resto-et">{sopra ? "kcal sopra l'obiettivo" : "kcal ancora disponibili"}</span>
              </div>
            )}
            {!vacationActive && calorieGoal > 0 && (
              <div className="cb-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={perc} aria-label="Calorie di oggi"><span className={sopra ? "over" : ""} style={{ width: `${perc}%` }} /></div>
            )}
            <div className="cb-riga-num">
              {calorieGoal > 0 && !vacationActive && <span>Mangiate <b>{totals.calories.toLocaleString("it-IT")}</b></span>}
              <span>Obiettivo {obiettivo}</span>
            </div>
            {(() => {
              const kd = Math.round(Number(dietaProf.dieta?.target?.kcal));
              if (!(kd > 0) || kd === calorieGoal || editingGoal) return null;
              return (
                <button type="button" className="cb-allinea" onClick={async () => {
                  const previous = calorieGoal;
                  setCalorieGoal(kd);
                  const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ calorieGoal: kd }) }).catch(() => null);
                  if (!res?.ok) { setCalorieGoal(previous); avvisaNonSalvato("l'obiettivo di calorie"); }
                }}>La tua dieta dice {kd.toLocaleString("it-IT")} kcal — usa questo</button>
              );
            })()}
          </div>
        );
      })()}
      {/* Una riga sola invece di tre barre impilate — lo stesso dato (i
          grammi contano più della barra), a colpo d'occhio come il resto
          della scheda, non tre righe separate da leggere una per una. */}
      <div className="macros-summary">
        {[
          { label: "Proteine", value: totals.protein, target: macroTargets?.proteinG, color: "var(--accent)" },
          { label: "Carbo", value: totals.carbs, target: macroTargets?.carbsG, color: "var(--orange)" },
          { label: "Grassi", value: totals.fat, target: macroTargets?.fatG, color: "var(--green)" },
        ].map((m) => {
          const pct = m.target > 0 ? Math.min(100, Math.round((m.value / m.target) * 100)) : null;
          return (
            <span className="macro-item" key={m.label}>
              <span className="macro-item-head">
                <span className="macro-dot" style={{ background: m.color }} /> {m.label}
              </span>
              <strong>{Math.round(m.value)}{m.target > 0 ? `/${m.target}` : ""}g</strong>
              {/* Barra sotto ogni macro: quanto della quota del giorno è
                  già coperto — si legge a colpo d'occhio senza fare la
                  divisione a mente. Solo se c'è un obiettivo. */}
              {pct != null && (
                <span className="macro-bar" aria-hidden="true">
                  <span className="macro-bar-fill" style={{ width: `${pct}%`, background: m.color }} />
                </span>
              )}
            </span>
          );
        })}
      </div>

      {/* Aspetto Nuovo: i pulsanti affiancati in una riga (un terzo
          ciascuno); nel Classico il contenitore è "display: contents" e
          restano uno sotto l'altro come prima. */}
      {/* La settimana: sette barre (una per giorno completo) con la linea dell'obiettivo, e una frase in parole semplici */}
      {!s2 && !vacationActive && (() => {
        const s = settimanaCibo(righeSett, getTodayKey(), calorieGoal);
        const frase = fraseSettimana(s);
        if (!frase) return null;
        return (
          <div className="cb-sett">
            <div className="cb-idee-et">La settimana</div>
            <div className="cb-sett-barre" role="img" aria-label={frase}>
              <div className="cb-sett-area">
                {s.giorni.map((g) => {
                  const sopra = s.obiettivo && g.kcal != null && g.kcal > s.obiettivo * 1.05;
                  const altezza = g.kcal != null ? Math.max(3, (g.kcal / s.max) * 100) : 0;
                  return (
                    <span key={g.date} className="cb-sett-col">
                      <span className="cb-sett-trk">
                        {g.kcal != null && <em className={sopra ? "sopra" : ""} style={{ bottom: `calc(${altezza}% + 4px)` }}>{g.kcal.toLocaleString("it-IT")}</em>}
                        <i className={sopra ? "sopra" : ""} style={{ height: `${altezza}%` }} />
                      </span>
                    </span>
                  );
                })}
                {s.obiettivo && <span className="cb-sett-linea" style={{ "--r": s.obiettivo / s.max }} aria-hidden="true" />}
              </div>
              <div className="cb-sett-giorni" aria-hidden="true">
                {s.giorni.map((g) => <small key={g.date}>{new Date(`${g.date}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "narrow", timeZone: "UTC" })}</small>)}
              </div>
            </div>
            <p className="cb-sett-frase">{frase}</p>
          </div>
        );
      })()}

      {/* Il prossimo pasto del piano, già pronto da segnare */}
      {!vacationActive && (() => {
        const p = prossimoPastoDaFare(faseDelGiorno(getCurrentHour()), { dieta: dietaProf.dieta, gym: dietaProf.gym, giornoSettimana: weekdayKeyFromDateKey(getTodayKey()), pasti: meals });
        return p && (
          <div className="cb-dieta-ora">
            <div className="cb-dieta-testi"><span className="cb-dieta-et">{p.nome} · dalla tua dieta</span><span className="cb-dieta-testo">{p.testo}</span>
              <SceltaPasto testo={p.testo} chiave={p.chiave} scelte={scelteDieta[p.chiave] || {}} onScegli={(i, j) => setScelteDieta((s) => ({ ...s, [p.chiave]: { ...(s[p.chiave] || {}), [i]: j } }))} />
            </div>
            <button type="button" className="cb-btn" onClick={() => segnaDieta(p)} disabled={segnando || !scelteComplete(partiPasto(p.testo, p.chiave), scelteDieta[p.chiave])}>{segnando ? "Salvo…" : scelteComplete(partiPasto(p.testo, p.chiave), scelteDieta[p.chiave]) ? "L'ho mangiato" : "Scegli"}</button>
          </div>
        );
      })()}

      <div className="cb-idee-et">Altri modi per aggiungere</div>
      <div className="suggest-row">
        {!vacationActive && (
          <button
            type="button"
            className="suggest-btn"
            onClick={handleSuggest}
            disabled={suggesting || calorieGoal <= 0}
            title={calorieGoal <= 0 ? "Imposta prima un obiettivo di calorie" : "Suggerisci un pasto in base a quanto resta oggi"}
          >
            {suggesting ? "Penso…" : <><Ico name="sparkles" emoji="✨" /> Suggerisci un pasto</>}
          </button>
        )}
        {!vacationActive && (
          <button
            type="button"
            className="suggest-btn"
            onClick={handleFridgeRecipe}
            disabled={fridgeLoading || calorieGoal <= 0}
            title="Una ricetta con quello che hai già in dispensa"
          >
            {fridgeLoading ? "Penso…" : <><Ico name="snowflake" emoji="🧊" /> Cucina col frigo</>}
          </button>
        )}
        {!vacationActive && (
          <button type="button" className="suggest-btn recent-btn" onClick={toggleRecent} disabled={loadingRecent}>
            {loadingRecent ? "…" : recent ? "✕ Chiudi recenti" : <><Ico name="history" emoji="⟲" /> Ripeti un pasto</>}
          </button>
        )}
        {!vacationActive && savedRecipes.length > 0 && (
          <button type="button" className="suggest-btn recent-btn" onClick={() => setShowFavorites((v) => !v)}>
            {showFavorites ? "✕ Chiudi preferiti" : `★ Preferiti (${savedRecipes.length})`}
          </button>
        )}
      </div>
      {showFavorites && (
        <div className="recent-meals">
          {savedRecipes.map((item) => (
            <div className="recent-meal favorite-meal" key={item.name}>
              <button type="button" className="favorite-meal-add" onClick={() => addFavorite(item)} disabled={Boolean(addingFavorite)}>
                <span className="recent-meal-name">{addingFavorite === item.name ? "Registro…" : item.name}</span>
                <span className="recent-meal-kcal">{item.calories} kcal</span>
              </button>
              <button type="button" className="favorite-meal-remove" onClick={() => removeFavorite(item.name)} aria-label="Togli dai preferiti" title="Togli dai preferiti">✕</button>
            </div>
          ))}
        </div>
      )}
      {recent && (
        <div className="recent-meals">
          {recent.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessun pasto recente diverso da quelli di oggi</span>}
          {recent.map((item) => (
            <button type="button" key={item.name} className="recent-meal" onClick={() => addRecent(item)} disabled={Boolean(addingRecent)}>
              <span className="recent-meal-name">{addingRecent === item.name ? "Registro…" : item.name}</span>
              <span className="recent-meal-kcal">{item.calories} kcal</span>
            </button>
          ))}
        </div>
      )}
      {suggestError && <span className="dim" style={{ fontSize: "12px", color: "var(--red)" }}>{suggestError}</span>}
      {suggestion && (
        <div className="suggestion-card">
          <div className="suggestion-name">{suggestion.suggestion}</div>
          {suggestion.reason && <div className="suggestion-reason">{suggestion.reason}</div>}
          <div className="suggestion-macros">
            {suggestion.calories} kcal · {suggestion.protein}g prot · {suggestion.carbs}g carb · {suggestion.fat}g grassi
          </div>
          <div className="suggestion-actions">
            <button type="button" onClick={handleAddSuggestion} disabled={addingSuggestion}>
              {addingSuggestion ? "…" : "+ Aggiungi"}
            </button>
            <button type="button" className="ghost" onClick={handleSuggest} disabled={suggesting}>
              Un altro
            </button>
          </div>
        </div>
      )}
      {fridgeError && <span className="dim" style={{ fontSize: "12px", color: "var(--red)" }}>{fridgeError}</span>}
      {fridgeRecipe && (
        <div className="suggestion-card fridge-recipe-card">
          <div className="suggestion-name">🧊 {fridgeRecipe.title}</div>
          <div className="fridge-recipe-ingredients">
            <span className="fridge-recipe-label">Ingredienti</span>
            <ul>
              {fridgeRecipe.ingredients.map((ing, i) => <li key={i}>{ing}</li>)}
            </ul>
          </div>
          <div className="fridge-recipe-steps">
            <span className="fridge-recipe-label">Preparazione</span>
            <ol>
              {fridgeRecipe.steps.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </div>
          {fridgeRecipe.missing.length > 0 && (
            <div className="fridge-recipe-missing">
              <span className="fridge-recipe-label">Da comprare</span>
              <span>{fridgeRecipe.missing.join(", ")}</span>
            </div>
          )}
          <div className="suggestion-macros">
            {fridgeRecipe.calories} kcal · {fridgeRecipe.protein}g prot · {fridgeRecipe.carbs}g carb · {fridgeRecipe.fat}g grassi
          </div>
          <div className="suggestion-actions">
            <button type="button" onClick={handleAddFridgeRecipe} disabled={addingFridgeRecipe}>
              {addingFridgeRecipe ? "…" : "+ Aggiungi"}
            </button>
            <button type="button" className="ghost" onClick={handleFridgeRecipe} disabled={fridgeLoading}>
              Un'altra ricetta
            </button>
          </div>
        </div>
      )}

      {/* nella nuova struttura i pasti stanno nelle righe delle fasce, in cima */}
      {!s2 && (<>
      <div className="cb-idee-et">Pasti di oggi</div>
      <div className="meal-list">
        {meals.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessun pasto oggi</span>}
        {meals.map(rigaPasto)}
      </div>
      </>)}

      </>)}
    </div>
  );
}
