"use client";

import { useRef, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getCurrentHour } from "@/lib/date";
import { WEEKDAY_LABELS, GYM_TIME_LABELS, GYM_WEEK_ORDER, weekdayKeyFromDateKey, fixedMealsForGymTime, isMedicineActive } from "@/lib/dietPlan";
import { fileToCompressedImage } from "@/lib/clientImage";
import { leggiFile } from "@/lib/appuntiPdf";
import { SHOPPING_CATEGORIES, OTHER_CATEGORY, eVerduraLibera } from "@/lib/shoppingCategories";
import { IconChevronDown, IconCamera } from "./icons";
import SceltaPasto from "./SceltaPasto";
import { partiPasto, scelteComplete, testoDelPasto } from "@/lib/dietaScelte";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { avvisaNonSalvato } from "@/lib/avviso";
import { useDueTocchi } from "@/lib/dueTocchi";

// Un pasto della dieta di oggi, con un tasto per registrarlo in
// Nutrizione com'è (stessa stima automatica di calorie/macro di quando
// lo scrivi a mano) — niente da ridigitare solo perché "è quello che
// dovevo mangiare". onLog aggiorna lo stato del genitore, non c'è stato
// locale qui: nessun problema a essere ridefinita a ogni render.
// Stessa resa di formatAmount in lib/shoppingList.js (kg/l oltre i
// 1000) — duplicata qui, non esportata: qui serve solo per il numero
// "manca ancora", non per costruire la lista.
function fmtItemAmount(n, unit) {
  if (unit === "g" && n >= 1000) return `${String(n / 1000).replace(".", ",")} kg`;
  if (unit === "ml" && n >= 1000) return `${String(n / 1000).replace(".", ",")} l`;
  return `${String(n).replace(".", ",")} ${unit}`;
}

// Cosa manca DAVVERO comprare di una voce — usata sia nella riga sia
// nella lista condivisa (WhatsApp/Note): senza questa, "insalata — 1,4
// kg" veniva condivisa per intero anche quando in realtà, con 100g già
// in frigo, ne bastava comprare 1,3 kg — chi va a fare la spesa
// comprava più del necessario.
function remainingQty(item) {
  if (!item.haveAmount) return item.quantity;
  const left = item.amount - item.haveAmount;
  if (left <= 0) return "ne hai già abbastanza";
  return `manca ${fmtItemAmount(left, item.unit)}`;
}

// I cinque pasti della giornata, con l'ora entro cui "tocca" ancora (serve a capire qual è il prossimo).
const PASTI_GIORNO = [
  { key: "colazione", label: "Colazione", fino: 10 },
  { key: "spuntinoMattina", label: "Spuntino", fino: 12 },
  { key: "pranzo", label: "Pranzo", fino: 15 },
  { key: "spuntinoPomeriggio", label: "Merenda", fino: 19 },
  { key: "cena", label: "Cena", fino: 24 },
];
const GIORNI_CORTI = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
function giornoPiu(key, n) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
}
// I pasti previsti da un giorno: dalla dieta (pranzo e cena per giorno della settimana) e dalla palestra di quel giorno (colazione e merenda).
function pastiDelGiorno(dietPlan, gymSchedule, key) {
  if (!dietPlan?.fixed) return [];
  const wk = weekdayKeyFromDateKey(key);
  const fissi = fixedMealsForGymTime(dietPlan.fixed, gymSchedule?.[wk] || "riposo");
  const testi = { colazione: fissi.colazione, spuntinoMattina: dietPlan.fixed.spuntinoMattina, pranzo: dietPlan.weekly?.[wk]?.pranzo, spuntinoPomeriggio: fissi.spuntinoPomeriggio, cena: dietPlan.weekly?.[wk]?.cena };
  return PASTI_GIORNO.map((p) => ({ ...p, testo: typeof testi[p.key] === "string" ? testi[p.key].trim() : "" })).filter((p) => p.testo);
}

function DietMealRow({ mealKey, label, description, logging, logged, onLog, prossimo = false, soloLettura = false }) {
  // Pasto con alternative ("A oppure B"): si sceglie cosa si mangia, e si registra solo quello (le calorie contano una scelta, non tutte).
  const [scelte, setScelte] = useState({});
  const parti = partiPasto(description, mealKey);
  const conScelta = parti.some((p) => p.opzioni);
  const pronta = scelteComplete(parti, scelte);
  return (
    <div className={`diet-meal${prossimo ? " prossimo" : ""}${logged ? " fatto" : ""}${conScelta ? " con-scelta" : ""}`}>
      <span>
        {prossimo && <em className="diet-meal-tag">prossimo</em>}
        <strong>{label}</strong> — {description}
        {conScelta && !soloLettura && !logged && <SceltaPasto testo={description} chiave={mealKey} scelte={scelte} onScegli={(i, j) => setScelte((s) => ({ ...s, [i]: j }))} />}
      </span>
      {!soloLettura && (
        <button type="button" className={`diet-meal-log-btn${logged ? " done" : ""}`} disabled={logging || logged || !pronta} onClick={() => onLog(mealKey, testoDelPasto(description, scelte, mealKey))}>
          {logged ? "✓" : logging ? "…" : pronta ? "Registra" : "Scegli"}
        </button>
      )}
    </div>
  );
}

// Il campo file è nascosto e la <label> fa da pulsante — il selettore di
// file nativo è impossibile da impaginare come il resto. Compare due volte
// (grande quando non c'è ancora una dieta, piccolo per aggiornarla), da cui
// `small`. Azzerare e.target.value dopo la lettura serve a poter ricaricare
// la stessa identica foto due volte di fila: senza, il browser non emette
// un secondo change perché il valore non è cambiato.
function DietScanButton({ scanning, label, small = false, onFiles }) {
  return (
    <label className={`diet-scan-btn${small ? " small" : ""}${scanning ? " disabled" : ""}`}>
      <IconCamera /> {scanning ? "Leggo la scheda…" : label}
      <input
        type="file"
        accept="image/*,application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.txt,.md"
        multiple
        hidden
        disabled={scanning}
        onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }}
      />
    </label>
  );
}

// vista: "dieta" o "spesa" (la scheda Cibo mostra una cosa alla volta, senza i due interruttori); senza, come prima: due sezioni a scomparsa.
export default function DietaSpesa({ active, vista = null }) {
  const [showDiet, setShowDiet] = useState(false);
  const [showDietExtra, setShowDietExtra] = useState(false);
  const [giornoDieta, setGiornoDieta] = useState(0); // 0 = oggi, 1 = domani… fino a 6
  const [showGymSchedule, setShowGymSchedule] = useState(false);
  const [gymSchedule, setGymSchedule] = useState({});
  const [savingGymDay, setSavingGymDay] = useState(null);
  const [dietPlan, setDietPlan] = useState(null);
  const [dietPlanLoaded, setDietPlanLoaded] = useState(false);
  const [scanningDiet, setScanningDiet] = useState(false);
  const [dietScanError, setDietScanError] = useState(null);
  const [loggingMeal, setLoggingMeal] = useState(null);
  // Quali righe della dieta sono già registrate oggi: si legge dai pasti
  // di oggi (dietMealKey, messo da /api/nutrition/estimate), non da uno
  // stato che sparisce chiudendo l'app — prima, riaprendo, "Registra"
  // ricompariva anche per il pranzo già segnato.
  const [todayMeals, setTodayMeals] = useState([]);
  // Registrato subito dopo il tocco (prima che il giro di lettura torni):
  // si somma a quello che dicono i pasti di oggi.
  const [justLogged, setJustLogged] = useState({});
  // Preso/non preso oggi vive nel log giornaliero (vedi app/api/medicines),
  // non nel profilo — la dieta descrive QUALI farmaci ci sono in generale,
  // il log dice se questo li ha già presi oggi.
  const [medicinesTaken, setMedicinesTaken] = useState({});
  const [togglingMedicine, setTogglingMedicine] = useState(null);
  const [showShoppingList, setShowShoppingList] = useState(false);
  const [fullShoppingList, setShoppingList] = useState([]);
  // Voci i cui pasti sono stati tutti tolti: restano nei dati, non in vista.
  // Verdura libera: mai in lista (le voci già salvate si nascondono qui, quelle nuove non si creano più: lib/shoppingList.js).
  const shoppingList = fullShoppingList.filter((i) => !i.inactive && !eVerduraLibera(i));
  const [generatingList, setGeneratingList] = useState(false);
  // Giorni lun–dom senza spesa (es. fuori casa): la lista li salta. Valgono
  // per la prossima generazione, non si salvano.
  const [skipDays, setSkipDays] = useState([]);
  const [listError, setListError] = useState(null);
  const [newItemName, setNewItemName] = useState("");
  const [hideDone, setHideDone] = useState(false);
  const [editingHaveId, setEditingHaveId] = useState(null);
  const [haveDraft, setHaveDraft] = useState("");
  const [addingItem, setAddingItem] = useState(false);
  const [loggingExpense, setLoggingExpense] = useState(false);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expensePayment, setExpensePayment] = useState("carta");
  const [expenseLogged, setExpenseLogged] = useState(false);
  const [expenseError, setExpenseError] = useState(null);
  const MEAL_SLOT_LABELS = [["colazione", "Colazione"], ["spuntinoMattina", "Spuntino"], ["pranzo", "Pranzo"], ["spuntinoPomeriggio", "Merenda"], ["cena", "Cena"]];

// Fila delle scritture sulla lista della spesa — vedi queueListWrite.
  const listWrites = useRef(Promise.resolve());
  const pendingListWrites = useRef(0);

  useAutoRefresh(() => {
    cachedFetch("/api/nutrition").then((d) => setTodayMeals(d.meals || [])).catch(() => {});
    cachedFetch("/api/profile?light=1")
      .then((d) => setGymSchedule(d.profile?.gymSchedule || {}))
      .catch(() => {});
    cachedFetch("/api/medicines").then((d) => setMedicinesTaken(d.medicines || {})).catch(() => {});
  }, 90000, active);

  // Dieta e lista della spesa: 10 KB che cambiano solo da questa scheda
  // (o da una cattura, che fa ripartire il giro comunque) — letti
  // all'apertura e poi al massimo ogni mezz'ora, non ogni 90 secondi
  // insieme al resto.
  useAutoRefresh(() => {
    // (6 dic 2026, "quando apro dieta fa caricamento troppo lungo e brutto") la copia del profilo vale 10 minuti, come in
    // CardNutrizione che la legge già: aprire Dieta non rilegge più il profilo intero ogni volta (lo cambiano solo le scritture
    // di questa scheda, che aggiornano lo stato da sole, o una cattura, che svuota la cache)
    cachedFetch("/api/profile", { ttlMs: 10 * 60 * 1000 })
      .then((d) => {
        setDietPlan(d.profile?.dietPlan || null);
        setDietPlanLoaded(true);
        // Con una scrittura sulla lista in volo, questa lettura può essere
        // partita prima di quella scrittura: riporterebbe la lista indietro
        // per un attimo. La risposta della scrittura stessa la aggiorna.
        if (pendingListWrites.current === 0) setShoppingList(d.profile?.shoppingList || []);
      })
      .catch(() => {});
  }, 30 * 60 * 1000, active);

  // Il pasto della dieta diventa un pasto vero in Nutrizione, con la
  // stessa stima automatica di calorie/macro di quando lo scrivi a mano —
  // niente da ridigitare solo perché "è quello che dovevo mangiare".
  // Segnato come già registrato per il resto della sessione (non tocca il
  // server, solo la vista: registrarlo due volte per errore è comunque
  // possibile e innocuo, qui è solo per non offrire lo stesso tasto due
  // volte di fila senza accorgersene).
  //
  // Ogni pasto veniva stimato da solo, senza sapere del totale della dieta
  // né degli altri pasti — cinque stime indipendenti, ognuna verosimile
  // per conto sua, potevano sommare ben oltre le kcal della dieta
  // (segnalato: registrando tutti i pasti si sfora). Ora si passa il
  // totale (dietPlan.target.kcal) e la descrizione degli altri pasti di
  // oggi, così il modello stima QUESTO pasto sapendo cosa resta nel
  // budget della giornata, non alla cieca — vedi lib/nutrition.js.
  async function logDietMeal(mealKey, description) {
    if (!description || loggingMeal) return;
    setLoggingMeal(mealKey);
    // Spunta subito, non dopo i 2-4 secondi della stima del modello: se
    // la scrittura fallisce, la spunta torna indietro.
    setJustLogged((prev) => ({ ...prev, [mealKey]: true }));
    try {
      const todayMealsByKey = {
        colazione: todayColazione,
        spuntinoMattina: dietPlan?.fixed?.spuntinoMattina,
        pranzo: todayDietPlan?.pranzo,
        spuntinoPomeriggio: todaySpuntinoPomeriggio,
        cena: todayDietPlan?.cena,
      };
      const dietOtherMeals = Object.entries(todayMealsByKey)
        .filter(([key, desc]) => key !== mealKey && typeof desc === "string" && desc.trim())
        .map(([key, desc]) => testoDelPasto(desc, {}, key));
      const res = await fetch("/api/nutrition/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, dietTotalKcal: dietPlan?.target?.kcal, dietOtherMeals, dietMealKey: mealKey }),
      });
      if (res.ok) {
        notifyCapture();
      } else {
        setJustLogged((prev) => ({ ...prev, [mealKey]: false }));
      }
    } catch {
      setJustLogged((prev) => ({ ...prev, [mealKey]: false }));
      avvisaNonSalvato("il pasto");
    } finally {
      setLoggingMeal(null);
    }
  }

  async function toggleMedicineTaken(name) {
    if (togglingMedicine) return;
    const taken = !medicinesTaken[name];
    const previousAt = medicinesTaken[name];
    setTogglingMedicine(name);
    setMedicinesTaken((prev) => {
      const next = { ...prev };
      if (taken) next[name] = new Date().toISOString();
      else delete next[name];
      return next;
    });
    try {
      const res = await fetch("/api/medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, taken }),
      });
      if (!res.ok) {
        // rollback: la scrittura non è andata a buon fine, lo stato
        // ottimistico resterebbe sbagliato fino al prossimo giro (90s, o
        // più a lungo se la scheda non è attiva).
        setMedicinesTaken((prev) => {
          const next = { ...prev };
          if (previousAt) next[name] = previousAt;
          else delete next[name];
          return next;
        });
      }
    } catch {
      avvisaNonSalvato("il farmaco");
      setMedicinesTaken((prev) => {
        const next = { ...prev };
        if (previousAt) next[name] = previousAt;
        else delete next[name];
        return next;
      });
    } finally {
      setTogglingMedicine(null);
    }
  }

  // Pasti tolti dalla lista ("quella cena la salto"): un tocco, nessuna
  // rigenerazione — il server ricalcola le somme dai pasti che restano.
  const [showMealSkips, setShowMealSkips] = useState(false);
  async function toggleMealSlot(slot, off) {
    setListError(null);
    try {
      const json = await queueListWrite(async () => {
        const res = await fetch("/api/health/shopping-list/meal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slot, off }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
        return res.json();
      });
      if (json.shoppingList) setShoppingList(json.shoppingList);
    } catch {
      setListError("Non sono riuscito a salvare, riprova");
    }
  }

  async function generateShoppingList() {
    setGeneratingList(true);
    setListError(null);
    try {
      const res = await fetch("/api/health/shopping-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skipDays }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(json.error || "Non sono riuscito a preparare la lista");
        return;
      }
      if (json.shoppingList) setShoppingList(json.shoppingList);
      setShowShoppingList(true);
    } catch {
      setListError("Non sono riuscito a preparare la lista");
    } finally {
      setGeneratingList(false);
    }
  }

  // Ogni scrittura sulla lista (spunta, aggiunta, rimozione) riscrive sul
  // server l'intera lista, letta un attimo prima: due spunte fatte di fila
  // al supermercato partivano in parallelo, la seconda leggeva la lista
  // PRIMA che la prima avesse scritto e la sovrascriveva — la prima spunta
  // spariva al refresh successivo (segnalato: "spunto e non resta").
  // Stesso identico bug dei debiti (Luigi, 180€ → 30€). Qui le scritture
  // vanno in fila, una alla volta, così ognuna legge quello che la
  // precedente ha davvero scritto.
  function queueListWrite(work) {
    pendingListWrites.current += 1;
    const run = listWrites.current.then(work, work).finally(() => {
      pendingListWrites.current -= 1;
    });
    listWrites.current = run.catch(() => {});
    return run;
  }

  // "bought" = presa al supermercato, "inStock" = ce l'ho già a casa:
  // due gesti diversi, stesso effetto (non va comprata). Ottimistico, poi
  // la risposta del server è la verità — comprende anche le spunte fatte
  // nel frattempo, non solo questa.
  async function setItemFlag(item, flag) {
    const value = !item[flag];
    setShoppingList((prev) => prev.map((i) => (i.id === item.id ? { ...i, [flag]: value } : i)));
    setListError(null);
    try {
      const json = await queueListWrite(async () => {
        const res = await fetch("/api/health/shopping-list", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, [flag]: value }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
        return res.json();
      });
      if (json.shoppingList) setShoppingList(json.shoppingList);
    } catch {
      setShoppingList((prev) => prev.map((i) => (i.id === item.id ? { ...i, [flag]: !value } : i)));
      setListError("Non sono riuscito a salvare, riprova");
    }
  }

  // Quanto hai già in casa di un prodotto (es. 100g d'insalata quando la
  // dieta ne vuole 1400g) — un numero, non un tocco come "ce l'ho": la
  // voce resta da comprare, ma per la differenza. Solo per prodotti con
  // una quantità vera (amount/unit), niente per "quantità libera".
  async function setHaveAmount(item, value) {
    const prev = item.haveAmount;
    setShoppingList((list) => list.map((i) => (i.id === item.id ? { ...i, haveAmount: value } : i)));
    setListError(null);
    try {
      const json = await queueListWrite(async () => {
        const res = await fetch("/api/health/shopping-list", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, haveAmount: value }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
        return res.json();
      });
      if (json.shoppingList) setShoppingList(json.shoppingList);
    } catch {
      setShoppingList((list) => list.map((i) => (i.id === item.id ? { ...i, haveAmount: prev } : i)));
      setListError("Non sono riuscito a salvare, riprova");
    }
  }

  async function removeItem(item) {
    setShoppingList((prev) => prev.filter((i) => i.id !== item.id));
    setListError(null);
    try {
      const json = await queueListWrite(async () => {
        const res = await fetch(`/api/health/shopping-list?id=${item.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("scrittura fallita");
        return res.json();
      });
      if (json.shoppingList) setShoppingList(json.shoppingList);
    } catch {
      setShoppingList((prev) => (prev.some((i) => i.id === item.id) ? prev : [...prev, item]));
      setListError("Non sono riuscito a rimuovere la voce, riprova");
    }
  }

  async function addItem(e) {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name || addingItem) return;
    setAddingItem(true);
    setListError(null);
    try {
      const json = await queueListWrite(async () => {
        const res = await fetch("/api/health/shopping-list", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
        return res.json();
      });
      if (json.shoppingList) setShoppingList(json.shoppingList);
      setNewItemName("");
    } catch {
      setListError("Non sono riuscito ad aggiungere la voce, riprova");
    } finally {
      setAddingItem(false);
    }
  }

  // Registra la spesa fatta — carta o contanti si sceglie qui, mai
  // indovinato (lib/store.js). Non tocca la lista: spuntare "comprato" e
  // registrare l'importo restano due gesti separati, la persona decide se
  // e quando farli entrambi.
  async function logShoppingExpense(e) {
    e.preventDefault();
    const amount = Number(expenseAmount.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0 || loggingExpense) return;
    setLoggingExpense(true);
    setExpenseError(null);
    try {
      const boughtCount = shoppingList.filter((i) => i.bought).length;
      const description = boughtCount > 0 ? `Spesa alimentare (${boughtCount} articoli)` : "Spesa alimentare";
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, amount, paymentMethod: expensePayment }),
      });
      if (!res.ok) {
        setExpenseError("Non sono riuscito a registrare la spesa");
        return;
      }
      setExpenseAmount("");
      setExpenseLogged(true);
      notifyCapture();
    } catch {
      setExpenseError("Non sono riuscito a registrare la spesa");
    } finally {
      setLoggingExpense(false);
    }
  }

  // Una o più foto (pagine diverse della stessa scheda) in un'unica
  // lettura — sostituisce sempre l'intera dieta precedente, come quando il
  // dottore ne consegna una nuova di persona (punto 4: cambio dieta =
  // nuove foto, non serve toccare il codice).
  async function scanDietPhotos(fileList) {
    const files = Array.from(fileList || []).slice(0, 6);
    if (files.length === 0) return;
    setScanningDiet(true);
    setDietScanError(null);
    try {
      // foto → si comprimono e si mandano come immagini; PDF, Word (.docx) e file di testo → si legge il testo qui nel telefono e si manda come testo
      const images = [];
      const testi = [];
      for (const file of files) {
        if (/\.(pdf|docx?|txt|md|markdown)$/i.test(file.name) || file.type === "application/pdf" || file.type.includes("wordprocessingml") || file.type === "application/msword" || file.type.startsWith("text/")) {
          const pagine = await leggiFile(file);
          testi.push(pagine.map((p) => p.testo).join("\n"));
        } else {
          const { base64, mediaType } = await fileToCompressedImage(file);
          images.push({ image: base64, mediaType });
        }
      }
      const res = await fetch("/api/health/diet-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images, testo: testi.join("\n\n") }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDietScanError(json.error || "Non sono riuscito a leggere questa scheda");
        return;
      }
      setDietPlan(json.dietPlan);
      setShowDiet(true);
    } catch (e) {
      setDietScanError(e?.message || "Non sono riuscito a leggere questa scheda");
    } finally {
      setScanningDiet(false);
    }
  }

  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  async function removeDietPlan() {
    if (!dueTocchi.chiedi("dieta")) return;
    const res = await fetch("/api/health/diet-scan", { method: "DELETE" });
    if (!res.ok) {
      window.alert("Non sono riuscito a rimuoverla — riprova.");
      return;
    }
    setDietPlan(null);
  }

  // Deciso settimana per settimana (vedi la nota su GYM_TIME_LABELS in
  // lib/dietPlan.js) — un tocco, salva subito, niente pulsante "salva" a
  // parte per una modifica così piccola.
  // Stessa fila delle scritture della lista: ogni salvataggio manda il
  // calendario intero, e due giorni cambiati di seguito che arrivassero
  // al server in ordine invertito farebbero vincere il più vecchio.
  async function setGymDay(weekday, value) {
    const prima = gymSchedule;
    // il giorno si scrive sopra il programma appena riletto (lib/profiloSalva.js): un giorno cambiato da un altro dispositivo resta
    const cambia = (g) => ({ ...(g || {}), [weekday]: value });
    setGymSchedule(cambia(gymSchedule));
    setSavingGymDay(weekday);
    try {
      await queueListWrite(() => salvaCampoProfilo("gymSchedule", cambia).then((nuovo) => setGymSchedule(nuovo)));
    } catch {
      setGymSchedule(prima);
      avvisaNonSalvato("il giorno della palestra");
    } finally {
      setSavingGymDay(null);
    }
  }

  const todayKey = getTodayKey();
  const weekdayKey = weekdayKeyFromDateKey(todayKey);
  const todayDietPlan = dietPlan?.weekly?.[weekdayKey];
  const seasonalThisMonth = dietPlan?.seasonal?.[String(Number(todayKey.split("-")[1]))];

  const todayGymTime = gymSchedule[weekdayKey] || "riposo";
  const todayFixedMeals = dietPlan ? fixedMealsForGymTime(dietPlan.fixed, todayGymTime) : null;
  const todayColazione = todayFixedMeals?.colazione;
  const todaySpuntinoPomeriggio = todayFixedMeals?.spuntinoPomeriggio;

  // "medicines" è il nome nuovo (più di un farmaco possibile, ognuno col
  // suo orario) — "supplement" (singolare, senza orario) è come lo
  // salvavano le schede scansite prima di questo cambio: letto qui ancora
  // una volta, non sparisce dalla scheda di chi l'aveva già caricata.
  const allMedicines = dietPlan?.medicines?.length
    ? dietPlan.medicines
    : dietPlan?.supplement
      ? [{ ...dietPlan.supplement, time: dietPlan.supplement.time || "mattina" }]
      : [];
  const medicines = allMedicines.filter((m) => isMedicineActive(m, todayKey));

  // "Per un mese" dalla data della scheda — un mese di calendario dopo la
  // data di inizio, non 30 giorni fissi.
  function medicineEndLabel(startDate) {
    if (!startDate) return null;
    const [y, m, d] = startDate.split("-").map(Number);
    return new Date(Date.UTC(y, m, d, 12)).toLocaleDateString("it-IT", { day: "numeric", month: "long" });
  }

  // Per reparto, nell'ordine in cui si gira il supermercato — non
  // nell'ordine in cui il modello le ha tirate fuori. Le voci senza
  // reparto (aggiunte a mano) o con un reparto che non esiste più (lista
  // generata prima di un cambio di reparti — successo: sparivano tutte
  // tranne frutta e verdura) in fondo, sotto "altro": mai nascoste.
  const groupOf = (item) => (SHOPPING_CATEGORIES.includes(item.category) ? item.category : OTHER_CATEGORY);
  const groupedShopping = [...SHOPPING_CATEGORIES, OTHER_CATEGORY]
    .map((category) => ({ category, items: shoppingList.filter((item) => groupOf(item) === category) }))
    .filter((group) => group.items.length > 0);

  const toBuyCount = shoppingList.filter((i) => !i.bought && !i.inStock).length;
  const visibleGroups = hideDone
    ? groupedShopping
        .map((g) => ({ ...g, items: g.items.filter((i) => !i.bought && !i.inStock) }))
        .filter((g) => g.items.length > 0)
    : groupedShopping;

  // La lista, solo quello che manca, come testo semplice per reparti —
  // da mandare a chi va a fare la spesa (WhatsApp, Note, un messaggio):
  // il foglio di condivisione del telefono dove c'è, altrimenti negli
  // appunti. Tutto sul telefono, niente server in mezzo.
  const [shareStatus, setShareStatus] = useState("idle"); // idle | copied
  async function shareShoppingList() {
    const lines = ["🛒 Lista della spesa"];
    for (const group of groupedShopping) {
      const missing = group.items.filter((i) => !i.bought && !i.inStock);
      if (missing.length === 0) continue;
      lines.push("", group.category.toUpperCase());
      for (const i of missing) lines.push(`• ${i.name}${i.quantity ? ` — ${remainingQty(i)}` : ""}`);
    }
    const text = lines.join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareStatus("copied");
      setTimeout(() => setShareStatus("idle"), 1800);
    } catch {
      // Foglio chiuso senza scegliere niente, o appunti negati: nulla da segnalare.
    }
  }

  // Righe della dieta già registrate oggi: dal tag dietMealKey sui pasti
  // (messo da /api/nutrition/estimate) oppure, per i pasti registrati
  // prima che il tag esistesse, dal testo identico a quello della dieta.
  const dietTexts = {
    colazione: todayColazione,
    spuntinoMattina: dietPlan?.fixed?.spuntinoMattina,
    pranzo: todayDietPlan?.pranzo,
    spuntinoPomeriggio: todaySpuntinoPomeriggio,
    cena: todayDietPlan?.cena,
  };
  const loggedMeals = { ...justLogged };
  for (const m of todayMeals) {
    if (m.dietMealKey) loggedMeals[m.dietMealKey] = true;
    for (const [key, text] of Object.entries(dietTexts)) {
      if (typeof text === "string" && text.trim() && text.trim() === (m.name || "").trim()) loggedMeals[key] = true;
    }
  }

  // Giorno scelto nella dieta (0 = oggi): i suoi pasti, la palestra di quel giorno e, per oggi, qual è il prossimo da fare.
  const giornoScelto = giornoPiu(todayKey, giornoDieta);
  const weekdayScelto = weekdayKeyFromDateKey(giornoScelto);
  const gymScelto = gymSchedule[weekdayScelto] || "riposo";
  const pastiScelti = pastiDelGiorno(dietPlan, gymSchedule, giornoScelto);
  const oraAdesso = getCurrentHour();
  const prossimoOggi = pastiDelGiorno(dietPlan, gymSchedule, todayKey).find((p) => !loggedMeals[p.key] && oraAdesso < p.fino)?.key || null;
  const mostraDieta = vista ? vista === "dieta" : showDiet;
  const mostraSpesa = vista ? vista === "spesa" : showShoppingList;

  return (
    <div className="dieta-spesa">
      {!vista && <div className="diet-toggles-row">
        <button type="button" className={`diet-toggle${showDiet ? " open" : ""}`} onClick={() => setShowDiet((s) => !s)}>
          <IconChevronDown /> La mia dieta{dietPlan ? ` — ${dietPlan.target.kcal} kcal` : ""}
        </button>
        <button type="button" className={`diet-toggle${showShoppingList ? " open" : ""}`} onClick={() => setShowShoppingList((s) => !s)}>
          <IconChevronDown /> Lista della spesa
          {shoppingList.length > 0 ? (toBuyCount > 0 ? ` · ${toBuyCount} da comprare` : " · tutto comprato") : ""}
        </button>
      </div>}

      <div className="diet-plan">
        {mostraDieta && (
          <div className="diet-plan-body">
            {!dietPlan && !dietPlanLoaded ? (
              // mentre arriva il profilo: la sagoma della dieta (numeri, giorni, pasti), non il tasto "carica la dieta"
              <div className="diet-attesa" aria-busy="true" aria-label="Carico la dieta">
                <i className="diet-attesa-riga corta" />
                <i className="diet-attesa-riga giorni" />
                {[0, 1, 2, 3].map((n) => <i key={n} className="diet-attesa-riga pasto" />)}
              </div>
            ) : !dietPlan ? (
              <div className="diet-empty">
                {dietPlanLoaded && <span className="dim">Nessuna dieta caricata.</span>}
                <DietScanButton scanning={scanningDiet} label="Carica la dieta (foto o file)" onFiles={scanDietPhotos} />
                {dietScanError && <span className="whatsapp-error">{dietScanError}</span>}
              </div>
            ) : (
              <>
                <div className="diet-target">
                  <span><strong>{dietPlan.target.kcal}</strong> kcal</span>
                  <span>C <strong>{dietPlan.target.carbsG}g</strong></span>
                  <span>P <strong>{dietPlan.target.proteinG}g</strong></span>
                  <span>G <strong>{dietPlan.target.fatG}g</strong></span>
                  <span>fibre <strong>{dietPlan.target.fiberG}g</strong></span>
                </div>

                <div className="diet-giorni" role="tablist" aria-label="Giorno della dieta">
                  {Array.from({ length: 7 }, (_, n) => {
                    const k = giornoPiu(todayKey, n);
                    const [, , dd] = k.split("-");
                    return (
                      <button type="button" role="tab" aria-selected={giornoDieta === n} key={n} className={`diet-giorno${giornoDieta === n ? " on" : ""}`} onClick={() => setGiornoDieta(n)}>
                        <span>{n === 0 ? "Oggi" : GIORNI_CORTI[new Date(`${k}T12:00:00Z`).getUTCDay()]}</span>
                        <b>{Number(dd)}</b>
                      </button>
                    );
                  })}
                </div>

                {pastiScelti.length > 0 ? (
                  <>
                    <div className="diet-today-head">
                      {giornoDieta === 0 ? `Oggi (${WEEKDAY_LABELS[weekdayScelto]})` : giornoDieta === 1 ? `Domani (${WEEKDAY_LABELS[weekdayScelto]})` : WEEKDAY_LABELS[weekdayScelto]}{dietPlan.weekly?.[weekdayScelto]?.colori?.length > 0 && ` — colori: ${dietPlan.weekly[weekdayScelto].colori.join(", ")}`}
                      {gymScelto !== "riposo" && <span className="diet-gym-badge"> · palestra {GYM_TIME_LABELS[gymScelto].toLowerCase()}</span>}
                    </div>
                    {pastiScelti.map((p) => (
                      <DietMealRow key={p.key} mealKey={p.key} label={p.label} description={p.testo} logging={loggingMeal === p.key} logged={giornoDieta === 0 && loggedMeals[p.key]} onLog={logDietMeal} prossimo={giornoDieta === 0 && prossimoOggi === p.key} soloLettura={giornoDieta !== 0} />
                    ))}
                  </>
                ) : (
                  <span className="dim">Niente di previsto per questo giorno.</span>
                )}

                <div className="diet-gym-schedule">
                  <button type="button" className={`diet-toggle${showGymSchedule ? " open" : ""}`} onClick={() => setShowGymSchedule((s) => !s)}>
                    <IconChevronDown /> Palestra questa settimana
                  </button>
                  {showGymSchedule && (
                    <div className="diet-gym-schedule-rows">
                      {GYM_WEEK_ORDER.map((wk) => (
                        <label key={wk} className="diet-gym-schedule-row">
                          <span>{WEEKDAY_LABELS[wk].slice(0, 3)}</span>
                          <select
                            value={gymSchedule[wk] || "riposo"}
                            disabled={savingGymDay === wk}
                            onChange={(e) => setGymDay(wk, e.target.value)}
                          >
                            {Object.entries(GYM_TIME_LABELS).map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {dietPlan.notes.length > 0 && (
                  <details className="diet-regole">
                    <summary>Regole della dieta <span>{dietPlan.notes.length}</span></summary>
                    <ul className="diet-notes">
                      {dietPlan.notes.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </details>
                )}

                {medicines.map((m) => {
                  const endLabel = medicineEndLabel(m.startDate);
                  const taken = Boolean(medicinesTaken[m.name]);
                  return (
                    <div className={`diet-medicine${taken ? " taken" : ""}`} key={m.name}>
                      <span>
                        {m.name}{m.dose ? ` — ${m.dose}` : ""} · {m.time}
                        {endLabel ? ` — fino ${/^(1|8|11)\b/.test(endLabel) ? "all'" : "al "}${endLabel}.` : "."}
                      </span>
                      <button
                        type="button"
                        className={`diet-meal-log-btn${taken ? " done" : ""}`}
                        disabled={togglingMedicine === m.name}
                        onClick={() => toggleMedicineTaken(m.name)}
                      >
                        {taken ? "✓ presa" : togglingMedicine === m.name ? "…" : "Presa"}
                      </button>
                    </div>
                  );
                })}

                <button type="button" className={`diet-toggle${showDietExtra ? " open" : ""}`} onClick={() => setShowDietExtra((s) => !s)}>
                  <IconChevronDown /> Sostituzioni e alimenti per colore
                </button>
                {showDietExtra && (
                  <div className="diet-extra">
                    {dietPlan.preferred.length > 0 && (
                      <div className="diet-extra-block">
                        <strong>Da preferire</strong>
                        <ul>{dietPlan.preferred.map((p, i) => <li key={i}>{p}</li>)}</ul>
                      </div>
                    )}
                    {dietPlan.avoid && (
                      <div className="diet-extra-block">
                        <strong>Da evitare</strong>
                        <p>{dietPlan.avoid}</p>
                      </div>
                    )}
                    {dietPlan.substitutions.carboidratiPranzo.length > 0 && (
                      <div className="diet-extra-block">
                        <strong>Sostituzioni carboidrati a pranzo</strong>
                        <ul>{dietPlan.substitutions.carboidratiPranzo.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </div>
                    )}
                    {dietPlan.substitutions.secondiPiatti.length > 0 && (
                      <div className="diet-extra-block">
                        <strong>Sostituzioni secondi piatti</strong>
                        <ul>{dietPlan.substitutions.secondiPiatti.map((s, i) => <li key={i}>{s}</li>)}</ul>
                        {dietPlan.substitutions.secondiPiattiNota && <p className="dim">{dietPlan.substitutions.secondiPiattiNota}</p>}
                      </div>
                    )}
                    {dietPlan.substitutions.verdure && (
                      <div className="diet-extra-block">
                        <strong>Sostituzioni verdure</strong>
                        <p>{dietPlan.substitutions.verdure}</p>
                      </div>
                    )}
                    {Object.keys(dietPlan.colors).length > 0 && (
                      <div className="diet-extra-block">
                        <strong>Alimenti per colore</strong>
                        <ul>
                          {Object.entries(dietPlan.colors).map(([color, foods]) => (
                            <li key={color}><strong>{color}:</strong> {foods}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {seasonalThisMonth && (
                      <div className="diet-extra-block">
                        <strong>Di stagione questo mese</strong>
                        <p>Frutta: {seasonalThisMonth.frutta}</p>
                        <p>Verdura: {seasonalThisMonth.verdura}</p>
                      </div>
                    )}
                  </div>
                )}

                <div className="diet-actions">
                  <DietScanButton scanning={scanningDiet} label="Aggiorna (foto o file)" small onFiles={scanDietPhotos} />
                  <button type="button" className={`diet-remove-link${dueTocchi.armato === "dieta" ? " in-conferma" : ""}`} onClick={removeDietPlan}>{dueTocchi.armato === "dieta" ? "tocca di nuovo per rimuoverla" : "rimuovi dieta"}</button>
                </div>
                {dietScanError && <span className="whatsapp-error">{dietScanError}</span>}
              </>
            )}
          </div>
        )}
      </div>

      <div className="diet-plan">
        {mostraSpesa && (
          <div className="diet-plan-body">
            <div className="diet-actions">
              <button type="button" className="diet-scan-btn small" onClick={generateShoppingList} disabled={generatingList || !dietPlan}>
                {generatingList ? "Preparo la lista…" : "Genera lista dalla dieta"}
              </button>
              {toBuyCount > 0 && (
                <button type="button" className="diet-scan-btn small" onClick={shareShoppingList}>
                  {shareStatus === "copied" ? "Copiata ✓" : "↗ Condividi"}
                </button>
              )}
            </div>
            {/* le opzioni (giorni fuori casa, spiegazione, pasti che salto) in fondo e chiuse: la lista viene per prima (l'ordine lo dà il CSS) */}
            <details className="spesa-opzioni">
            <summary>Opzioni della lista</summary>
            {dietPlan && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                <span className="dim" style={{ fontSize: "11px" }}>Non sono a casa:</span>
                {GYM_WEEK_ORDER.map((wk) => (
                  <button
                    key={wk}
                    type="button"
                    className="refresh-btn"
                    aria-pressed={skipDays.includes(wk)}
                    style={skipDays.includes(wk) ? { textDecoration: "line-through", opacity: 0.6 } : undefined}
                    onClick={() => setSkipDays((s) => (s.includes(wk) ? s.filter((d) => d !== wk) : [...s, wk]))}
                  >
                    {WEEKDAY_LABELS[wk].slice(0, 3)}
                  </button>
                ))}
              </div>
            )}
            {!dietPlan && <span className="dim" style={{ fontSize: "11px" }}>Carica prima la tua dieta qui sopra.</span>}
            {dietPlan && (
              <span className="dim" style={{ fontSize: "11px" }}>
                Quantità esatte della dieta da lunedì a domenica (meno i giorni che hai segnato fuori casa), contando la palestra come l'hai segnata qui sopra. "Ce l'ho" per quello che hai già in casa, "ne ho già un po'" se non basta per tutta la settimana, la spunta per quello che compri.
              </span>
            )}
            {fullShoppingList.some((i) => i.parts) && (
              <div>
                <button type="button" className={`diet-toggle${showMealSkips ? " open" : ""}`} onClick={() => setShowMealSkips((s) => !s)}>
                  <IconChevronDown /> Pasti che salto
                </button>
                {showMealSkips && (
                  <div className="diet-gym-schedule-rows">
                    {GYM_WEEK_ORDER.map((wk) => (
                      <div key={wk} style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                        <span style={{ width: "34px" }}>{WEEKDAY_LABELS[wk].slice(0, 3)}</span>
                        {MEAL_SLOT_LABELS.map(([meal, label]) => {
                          const slot = `${wk}:${meal}`;
                          const parts = fullShoppingList.flatMap((i) => (i.parts || []).filter((p) => p.slot === slot));
                          if (parts.length === 0) return null;
                          const off = parts.some((p) => p.off);
                          return (
                            <button
                              key={meal}
                              type="button"
                              className="refresh-btn"
                              aria-pressed={off}
                              style={off ? { textDecoration: "line-through", opacity: 0.6 } : undefined}
                              onClick={() => toggleMealSlot(slot, !off)}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            </details>
            {listError && <span className="whatsapp-error">{listError}</span>}

            {/* Al supermercato le voci già prese non servono più: un tocco
                le nasconde tutte insieme, senza toccare la lista. */}
            {shoppingList.some((i) => i.bought || i.inStock) && (
              <button type="button" className="refresh-btn shopping-hide-done" onClick={() => setHideDone((v) => !v)}>
                {hideDone ? "mostra tutto" : `nascondi le fatte (${shoppingList.filter((i) => i.bought || i.inStock).length})`}
              </button>
            )}
            {shoppingList.length > 0 && (
              <ul className="shopping-items">
                {visibleGroups.map((group) => [
                  <li key={`group-${group.category}`} className="shopping-group">{group.category}</li>,
                  ...group.items.map((item) => (
                  <li key={item.id} className={item.bought || item.inStock ? "bought" : ""}>
                    <label className="shopping-item-check">
                      <input type="checkbox" checked={Boolean(item.bought)} disabled={Boolean(item.inStock)} onChange={() => setItemFlag(item, "bought")} />
                      <span className="shopping-item-name">{item.name}</span>
                      {item.quantity && <span className="shopping-item-qty">{remainingQty(item)}</span>}
                    </label>
                    {!item.bought && item.amount != null && (
                      editingHaveId === item.id ? (
                        <form
                          className="shopping-item-have-edit"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const v = parseFloat(haveDraft.replace(",", "."));
                            setEditingHaveId(null);
                            setHaveAmount(item, Number.isFinite(v) && v > 0 ? v : null);
                          }}
                        >
                          <input
                            type="number"
                            step="any"
                            min="0"
                            autoFocus
                            value={haveDraft}
                            onChange={(e) => setHaveDraft(e.target.value)}
                            onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                            placeholder={item.unit}
                          />
                        </form>
                      ) : (
                        <button
                          type="button"
                          className={`shopping-item-have${item.haveAmount ? " active" : ""}`}
                          title={item.haveAmount ? `Ne hai già ${fmtItemAmount(item.haveAmount, item.unit)} — tocca per cambiare` : "Ne hai già un po', ma non abbastanza per tutta la settimana"}
                          onClick={() => {
                            setHaveDraft(item.haveAmount ? String(item.haveAmount).replace(".", ",") : "");
                            setEditingHaveId(item.id);
                          }}
                        >
                          {item.haveAmount ? `hai ${fmtItemAmount(item.haveAmount, item.unit)}` : "ne ho già un po'"}
                        </button>
                      )
                    )}
                    {!item.bought && (
                      <button
                        type="button"
                        className={`shopping-item-stock${item.inStock ? " active" : ""}`}
                        title={item.inStock ? "Rimetti in lista" : "Ce l'ho già a casa, non va comprata"}
                        onClick={() => setItemFlag(item, "inStock")}
                      >
                        {item.inStock ? "in casa" : "ce l'ho"}
                      </button>
                    )}
                    <button type="button" className="shopping-item-remove" onClick={() => removeItem(item)} aria-label={`Togli «${item.name}» dalla lista`} title="Togli dalla lista">✕</button>
                  </li>
                  )),
                ])}
              </ul>
            )}

            <form className="shopping-add-form" onSubmit={addItem}>
              <input
                type="text"
                placeholder="aggiungi un alimento…"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
              />
              <button type="submit" disabled={addingItem || !newItemName.trim()} aria-label="Aggiungi alla lista della spesa">+</button>
            </form>

            <form className="shopping-expense-form" onSubmit={logShoppingExpense}>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="totale speso (€)"
                value={expenseAmount}
                onChange={(e) => { setExpenseAmount(e.target.value); setExpenseLogged(false); }}
              />
              <div className="shopping-expense-payment">
                <button type="button" className={expensePayment === "carta" ? "active" : ""} onClick={() => setExpensePayment("carta")}>Carta</button>
                <button type="button" className={expensePayment === "contanti" ? "active" : ""} onClick={() => setExpensePayment("contanti")}>Contanti</button>
              </div>
              <button type="submit" className="shopping-expense-submit" disabled={loggingExpense || !expenseAmount}>
                {loggingExpense ? "…" : expenseLogged ? "✓ Registrata" : "Registra la spesa"}
              </button>
            </form>
            {expenseError && <span className="whatsapp-error">{expenseError}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
