"use client";

import { useEffect, useRef, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { fileToCompressedImage } from "@/lib/clientImage";
import { IconReceipt, IconCamera } from "./icons";
import { fractionDigits } from "@/lib/money";
import { groupByCategory, categoryOf, CATEGORIE, parolaNota } from "@/lib/expenseCategories";
import { imparaCategoria } from "@/lib/categorieImparate";
import Ico from "./Ico";
import { APP, haFunzione } from "@/lib/app";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { avvisaNonSalvato } from "@/lib/avviso";
import { stessoTrattoMeseScorso } from "@/lib/date";
import { calcolaDivisione } from "@/lib/dividiSpesa";

function fmtEuro(n) {
  return `€ ${n.toLocaleString("it-IT", fractionDigits(n))}`;
}

function fmtWhen(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short" }) + " · " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

function fmtWarranty(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function fmtNextDate(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
}

// Garanzia legale di conformità sui beni fisici in Italia/UE: 24 mesi dalla
// consegna (Codice del Consumo, art. 132) — un default sensato da proporre,
// non un vincolo: resta modificabile o cancellabile riga per riga.
function defaultWarrantyDate() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 2);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Un registro, non un saldo: ogni spesa è una riga a sé, con data e importo
// — così si vede dove finiscono i soldi, contanti compresi. La cattura
// ("gelato 15 euro") la popola da sola; qui si corregge quando l'importo
// non è stato riconosciuto, o si aggiunge a mano.
// Chiusa di default, come "Debiti e crediti" in CardFinanze.js — stessa
// idea, stesso nome di chiave (solo il pezzo finale cambia), la lista
// delle singole spese non deve restare sempre in vista sulla Home.
const EXPENSES_OPEN_KEY = "personalos:expenses-open";

export default function CardSpese({ active }) {
  const [expenses, setExpenses] = useState([]);
  const [totals, setTotals] = useState({ today: 0, week: 0, month: 0 });
  const [subscriptions, setSubscriptions] = useState([]);
  const [subsTotal, setSubsTotal] = useState(0);
  const [showSubs, setShowSubs] = useState(false);
  const [expensesOpen, setExpensesOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editAmount, setEditAmount] = useState("");
  const [editingDescId, setEditingDescId] = useState(null);
  const [editDesc, setEditDesc] = useState("");
  const [editingDateId, setEditingDateId] = useState(null);
  const [editDate, setEditDate] = useState("");
  const [editingWarrantyId, setEditingWarrantyId] = useState(null);
  const [editWarranty, setEditWarranty] = useState("");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  // Spento di default significa "conta nel patrimonio", il comportamento
  // di sempre — acceso solo quando il patrimonio è già seguito altrove
  // (es. estratto conto) e sottrarre di nuovo lo falserebbe.
  const [reportOnly, setReportOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState(null);
  const [scannedItems, setScannedItems] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [addingExpense, setAddingExpense] = useState(false);
  // Entrate di denaro e contanti in cassa: solo dove sono attive (lib/app.js).
  const entrateAttive = haFunzione("entrate");
  const [newKind, setNewKind] = useState("uscita");
  const [cashBalance, setCashBalance] = useState(null);
  const fileInputRef = useRef(null);
  // Cambio valuta per le spese in viaggio — un pannellino a scomparsa nel
  // modulo di aggiunta, non un campo sempre visibile: la maggior parte
  // delle spese è già in euro. app/api/fx fa la conversione vera.
  const [showFx, setShowFx] = useState(false);
  const [fxAmount, setFxAmount] = useState("");
  const [fxCurrency, setFxCurrency] = useState("USD");
  const [showSplit, setShowSplit] = useState(false);
  const [splitWith, setSplitWith] = useState("");
  const [splitIncludeMe, setSplitIncludeMe] = useState(true);
  const [convertingFx, setConvertingFx] = useState(false);
  const [fxError, setFxError] = useState(null);
  async function handleConvertFx() {
    const value = parseFloat(fxAmount);
    if (!Number.isFinite(value) || value <= 0 || convertingFx) return;
    setConvertingFx(true);
    setFxError(null);
    try {
      const res = await fetch(`/api/fx?amount=${value}&from=${fxCurrency}`);
      const data = await res.json();
      if (!res.ok || typeof data.amountEur !== "number") throw new Error(data.error || "cambio non riuscito");
      setAmount(String(data.amountEur));
      setShowFx(false);
      setFxAmount("");
    } catch (error) {
      setFxError(error.message || "cambio non riuscito");
    } finally {
      setConvertingFx(false);
    }
  }
  // Solo per "quanto pesa questa spesa sul mio patrimonio" (vedi
  // expense-networth-pct più sotto) — un numero che cambia piano, letto
  // ogni 10 minuti, mai ogni 90 secondi insieme al resto della scheda.
  const [netWorth, setNetWorth] = useState(null);
  useAutoRefresh(() => {
    cachedFetch("/api/finance").then((d) => setNetWorth(d.latest?.netWorth ?? null)).catch(() => {});
  }, 10 * 60 * 1000, active);

  // Budget mensile per categoria — cambia raramente, letto ogni 30 minuti
  // come dieta/lista spesa (stesso profilo leggero già usato altrove).
  const [budgets, setBudgets] = useState({});
  // Le categorie imparate dalle tue correzioni (lib/categorieImparate.js): vincono sulle parole fisse.
  const [regole, setRegole] = useState([]);
  const [erroreRegole, setErroreRegole] = useState(null);
  const [editingBudgetCat, setEditingBudgetCat] = useState(null);
  const [budgetDraft, setBudgetDraft] = useState("");
  // Profilo INTERO, non leggero: expense_budgets non è nelle colonne
  // esplicite di quella lettura (select con colonne nominate fallisce in
  // blocco su una che manca ancora, finché la migrazione non è ovunque) —
  // qui va bene, gira ogni 30 minuti, non ogni 90 secondi.
  useAutoRefresh(() => {
    cachedFetch("/api/profile").then((d) => { setBudgets(d.profile?.expenseBudgets || {}); setRegole(d.profile?.expenseRules || []); }).catch(() => {});
  }, 30 * 60 * 1000, active);

  // Correggi la categoria di una spesa: Jarvis si ricorda l'esercente e la prossima volta la mette da solo.
  async function correggiCategoria(exp, categoria) {
    const prima = regole;
    const dopo = imparaCategoria(regole, exp.description, categoria, parolaNota);
    if (dopo === prima) return;
    setRegole(dopo);
    setErroreRegole(null);
    try {
      // la regola nuova si aggiunge alle regole appena rilette (lib/profiloSalva.js): una regola imparata altrove non si perde
      setRegole(await salvaCampoProfilo("expenseRules", (fresche) => imparaCategoria(Array.isArray(fresche) ? fresche : [], exp.description, categoria, parolaNota)));
    } catch { setRegole(prima); setErroreRegole("Non sono riuscito a ricordare la categoria. Se resta così, esegui la migrazione 060 su Supabase."); }
  }

  function openBudgetEdit(category) {
    setEditingBudgetCat(category);
    setBudgetDraft(budgets[category] != null ? String(budgets[category]) : "");
  }
  async function commitBudgetEdit(category) {
    const value = budgetDraft.trim();
    setEditingBudgetCat(null);
    const num = value ? parseFloat(value) : null;
    const previous = budgets;
    const cambia = (b) => {
      const next = { ...(b || {}) };
      if (num != null && Number.isFinite(num) && num > 0) next[category] = num;
      else delete next[category];
      return next;
    };
    setBudgets(cambia(budgets));
    try {
      // il budget di questa categoria si scrive sopra i budget appena riletti: quelli cambiati altrove restano
      setBudgets(await salvaCampoProfilo("expenseBudgets", cambia));
    } catch {
      setBudgets(previous);
      avvisaNonSalvato("il budget");
    }
  }

  useAutoRefresh(load, 90000, active);

  // Quattordici barrette, una per giorno, dall'elenco già in mano: dove
  // sono finiti i soldi negli ultimi due settimane, a colpo d'occhio.
  const dayBars = (() => {
    const days = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      days.push({ key: d.toDateString(), label: d.toLocaleDateString("it-IT", { day: "numeric", month: "short" }), total: 0, today: i === 0 });
    }
    const byKey = Object.fromEntries(days.map((d) => [d.key, d]));
    for (const e of expenses) {
      if (e.amount == null || e.kind === "entrata") continue;
      const k = new Date(e.createdAt).toDateString();
      if (byKey[k]) byKey[k].total += e.amount;
    }
    const max = Math.max(1, ...days.map((d) => d.total));
    return days.map((d) => ({ ...d, pct: Math.round((d.total / max) * 100) }));
  })();

  const [showCats, setShowCats] = useState(false);
  const monthPace = (() => {
    const now = new Date();
    const day = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    if (day < 5 || !totals.month) return null;
    const projected = Math.round((totals.month / day) * daysInMonth);
    return `Di questo passo chiudi il mese a circa ${fmtEuro(projected)}`;
  })();
  const monthByCategory = (() => {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    return groupByCategory(expenses.filter((e) => new Date(e.createdAt) >= monthStart), regole).slice(0, 8);
  })();
  // Lo stesso tratto del mese scorso, categoria per categoria — stessa
  // finestra (dal 1° allo stesso giorno di oggi) del confronto totale già
  // sopra, solo spezzata per categoria. I 60 giorni che la scheda tiene
  // in mano bastano quasi sempre a coprirla; se non basta (mese lungo,
  // pochi giorni passati) manca solo il confronto, niente si rompe.
  const lastMonthByCategoryTotal = (() => {
    const now = new Date();
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevSameDay = stessoTrattoMeseScorso(now);
    const inRange = expenses.filter((e) => {
      const d = new Date(e.createdAt);
      return d >= prevMonthStart && d <= prevSameDay;
    });
    const map = {};
    for (const c of groupByCategory(inRange, regole)) map[c.category] = c.total;
    return map;
  })();
  // Carta vs contanti, questo mese contro lo stesso tratto del mese
  // scorso — stessa idea delle categorie sopra, due sole "categorie"
  // fisse invece di quelle lette dalla descrizione.
  const byPaymentMethod = (() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevSameDay = stessoTrattoMeseScorso(now);
    const sums = { carta: 0, contanti: 0 };
    const prevSums = { carta: 0, contanti: 0 };
    for (const e of expenses) {
      if (e.amount == null || e.kind === "entrata" || !sums.hasOwnProperty(e.paymentMethod || "")) continue;
      const d = new Date(e.createdAt);
      if (d >= monthStart) sums[e.paymentMethod] += e.amount;
      else if (d >= prevMonthStart && d <= prevSameDay) prevSums[e.paymentMethod] += e.amount;
    }
    return [
      { method: "carta", icon: "💳", total: sums.carta, prev: prevSums.carta },
      { method: "contanti", icon: "💵", total: sums.contanti, prev: prevSums.contanti },
    ].filter((m) => m.total > 0 || m.prev > 0);
  })();

  async function load() {
    try {
      const res = await fetch("/api/expenses");
      if (!res.ok) return;
      const data = await res.json();
      // una spesa appena eliminata (con "Annulla" ancora sullo schermo) sul server c'è ancora: non deve ricomparire
      setExpenses((data.expenses || []).filter((e) => e.id !== pendingIdRef.current));
      setTotals(data.totals || { today: 0, week: 0, month: 0 });
      setCashBalance(typeof data.cashBalance === "number" ? data.cashBalance : null);
    } finally {
      // Anche su un giro fallito (vedi CardSport per lo stesso bug) — senza,
      // un solo errore lasciava la scheda a caricare per sempre.
      setLoading(false);
    }
  }

  // Puro pattern su date/importi, nessuna chiamata al modello (vedi
  // lib/subscriptions.js) — ma legge tutta la storia delle spese, quindi
  // non ogni 90 secondi come il resto della scheda: una volta all'apertura,
  // dopo ogni cattura, e poi al massimo ogni mezz'ora. Un abbonamento
  // nuovo si rivela comunque solo alla seconda o terza ricorrenza.
  useAutoRefresh(() => {
    fetch("/api/expenses/subscriptions")
      .then((r) => r.json())
      .then((d) => {
        setSubscriptions(d.subscriptions || []);
        setSubsTotal(d.totalMonthly || 0);
      })
      .catch(() => {});
  }, 30 * 60 * 1000, active);

  async function handleAdd(e) {
    e.preventDefault();
    const amountNum = parseFloat(amount);
    if (!desc.trim() || !Number.isFinite(amountNum) || amountNum < 0 || saving) return;
    setSaving(true);
    const kind = entrateAttive ? newKind : "uscita";
    const splitTesto = kind === "uscita" && showSplit ? splitWith.trim() : "";
    const anteprimaSplit = splitTesto ? calcolaDivisione({ totale: amountNum, persone: splitTesto, includiMe: splitIncludeMe }) : null;
    const importoMio = anteprimaSplit ? anteprimaSplit.miaQuota : amountNum;
    const descMia = anteprimaSplit ? `${desc.trim()} (diviso in ${anteprimaSplit.partecipanti})` : desc.trim();
    const prevSplit = { showSplit, splitWith, splitIncludeMe };
    const draft = { id: `tmp-${Date.now()}`, description: descMia, amount: importoMio, createdAt: new Date().toISOString(), source: "manuale", affectsNetWorth: !reportOnly, kind };
    if (importoMio > 0 || !anteprimaSplit) {
      setExpenses((prev) => [draft, ...prev]);
      if (draft.kind !== "entrata") setTotals((t) => ({ today: t.today + importoMio, week: t.week + importoMio, month: t.month + importoMio }));
    }
    setDesc("");
    setNewKind("uscita");
    setAmount("");
    setReportOnly(false);
    setShowSplit(false);
    setSplitWith("");
    setSplitIncludeMe(true);
    setAddingExpense(false);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: desc.trim(),
          amount: amountNum,
          affectsNetWorth: draft.affectsNetWorth,
          kind: draft.kind,
          ...(splitTesto ? { splitWith: splitTesto, splitIncludeMe: prevSplit.splitIncludeMe } : {}),
        }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      await load();
      notifyCapture();
    } catch {
      if (importoMio > 0 || !anteprimaSplit) {
        setExpenses((prev) => prev.filter((e) => e.id !== draft.id));
        if (draft.kind !== "entrata") setTotals((t) => ({ today: t.today - importoMio, week: t.week - importoMio, month: t.month - importoMio }));
      }
      setDesc(desc.trim());
      setAmount(String(amountNum));
      setNewKind(draft.kind);
      setReportOnly(!draft.affectsNetWorth);
      setShowSplit(prevSplit.showSplit);
      setSplitWith(prevSplit.splitWith);
      setSplitIncludeMe(prevSplit.splitIncludeMe);
      setAddingExpense(true);
      avvisaNonSalvato("la spesa");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(exp) {
    setEditingId(exp.id);
    setEditAmount(exp.amount != null ? String(exp.amount) : "");
  }

  async function commitEdit(id) {
    const num = parseFloat(editAmount);
    if (!Number.isFinite(num) || num < 0) {
      setEditingId(null);
      return;
    }
    // "Impara dalle correzioni" (item 5, vedi lib/classify.js): un
    // importo corretto entro pochi minuti da una spesa nata da cattura è
    // un segnale forte che il modello ha letto male la cifra nella frase
    // — silenzioso, mai deve bloccare il salvataggio vero se fallisce.
    const original = expenses.find((e) => e.id === id);
    if (original && original.source === "cattura" && original.amount !== num) {
      const minutesSinceCreation = (Date.now() - new Date(original.createdAt).getTime()) / 60000;
      if (minutesSinceCreation < 30) {
        fetch("/api/corrections/field", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ field: "importo", text: original.description, wrongValue: original.amount, correctValue: num }),
        }).catch(() => {});
      }
    }
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: num }),
    }).catch(() => null);
    setEditingId(null);
    if (!res?.ok) { avvisaNonSalvato("l'importo"); return; }
    await load();
    notifyCapture();
  }

  function openEditDesc(exp) {
    setEditingDescId(exp.id);
    setEditDesc(exp.description);
  }

  async function commitDescEdit(id) {
    const trimmed = editDesc.trim();
    setEditingDescId(null);
    if (!trimmed) return;
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: trimmed }),
    }).catch(() => null);
    if (!res?.ok) { avvisaNonSalvato("la descrizione"); return; }
    await load();
    notifyCapture();
  }

  // Solo il giorno cambia — l'ora resta quella originale della cattura,
  // così "spostare una spesa su un altro giorno" non ne falsa anche l'ora.
  function openEditDate(exp) {
    const d = new Date(exp.createdAt);
    const pad = (n) => String(n).padStart(2, "0");
    setEditingDateId(exp.id);
    setEditDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }

  async function commitDateEdit(exp) {
    setEditingDateId(null);
    const [y, m, day] = editDate.split("-").map(Number);
    if (!y || !m || !day) return;
    const next = new Date(exp.createdAt);
    next.setFullYear(y, m - 1, day);
    const res = await fetch(`/api/expenses/${exp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ createdAt: next.toISOString() }),
    }).catch(() => null);
    if (!res?.ok) { avvisaNonSalvato("la data della spesa"); return; }
    await load();
    notifyCapture();
  }

  function openEditWarranty(exp) {
    setEditingWarrantyId(exp.id);
    setEditWarranty(exp.warrantyUntil || defaultWarrantyDate());
  }

  async function commitWarrantyEdit(id, value) {
    setEditingWarrantyId(null);
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ warrantyUntil: value || null }),
    }).catch(() => null);
    if (!res?.ok) { avvisaNonSalvato("la garanzia"); return; }
    await load();
    notifyCapture();
  }

  // Niente finestra "Sei sicuro?": la spesa sparisce subito dall'elenco e
  // per cinque secondi c'è un "Annulla" — la cancellazione vera parte solo
  // allo scadere. Come nelle app di posta: più veloce quando hai ragione,
  // recuperabile quando hai sbagliato riga.
  const [pendingRemove, setPendingRemove] = useState(null); // { exp, timer } | null
  const pendingIdRef = useRef(null); // l'id in attesa di "Annulla": serve a load(), che può partire proprio in quei 5 secondi
  pendingIdRef.current = pendingRemove?.exp.id ?? null;
  function handleRemove(id) {
    const exp = expenses.find((e) => e.id === id);
    if (!exp) return;
    if (pendingRemove) flushRemove(pendingRemove);
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    const timer = setTimeout(() => {
      setPendingRemove((cur) => (cur?.exp.id === id ? null : cur));
      flushRemove({ exp });
    }, 5000);
    setPendingRemove({ exp, timer });
  }
  function flushRemove({ exp, timer }) {
    clearTimeout(timer);
    fetch(`/api/expenses/${exp.id}`, { method: "DELETE" })
      .then((r) => { if (!r.ok) throw new Error("fallito"); return load(); })
      .then(() => notifyCapture())
      .catch(() => {
        // non cancellata sul server: ricompare qui, invece di sparire solo su questo schermo
        setExpenses((prev) => (prev.some((e) => e.id === exp.id) ? prev : [...prev, exp]));
        avvisaNonSalvato("la cancellazione della spesa");
      });
  }
  useEffect(() => {
    try {
      // senza una scelta salvata la lista parte APERTA (le ultime spese sono la cosa che si cerca di più); chi l'ha chiusa a mano la ritrova chiusa
      const salvata = localStorage.getItem(EXPENSES_OPEN_KEY);
      setExpensesOpen(salvata === null ? true : salvata === "1");
    } catch {
      // localStorage non disponibile — resta chiusa, non è un problema bloccante
    }
  }, []);

  function toggleExpensesOpen() {
    setExpensesOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(EXPENSES_OPEN_KEY, next ? "1" : "0");
      } catch {
        // idem sopra
      }
      return next;
    });
  }

  // Se si chiude o si mette via l'app prima dei cinque secondi, la
  // cancellazione parte subito (keepalive: la richiesta sopravvive alla
  // pagina) — altrimenti la spesa "eliminata" ricomparirebbe al ritorno.
  useEffect(() => {
    if (!pendingRemove) return;
    function onHide() {
      if (document.visibilityState !== "hidden") return;
      clearTimeout(pendingRemove.timer);
      fetch(`/api/expenses/${pendingRemove.exp.id}`, { method: "DELETE", keepalive: true }).catch(() => {});
      setPendingRemove(null);
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [pendingRemove]);

  function undoRemove() {
    if (!pendingRemove) return;
    clearTimeout(pendingRemove.timer);
    const { exp } = pendingRemove;
    setPendingRemove(null);
    setExpenses((prev) => (prev.some((e) => e.id === exp.id) ? prev : [...prev, exp]).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  // Legge una foto di scontrino — non registra niente da sola: le righe
  // trovate restano in revisione finché non premi "Registra" (Parte 6, un
  // pulsante, mai un caricamento automatico).
  async function handleScanFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanning(true);
    setScanError(null);
    setScannedItems(null);
    try {
      const { base64, mediaType } = await fileToCompressedImage(file);
      const res = await fetch("/api/expenses/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mediaType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "lettura fallita");
      setScannedItems(
        data.items.map((it) => ({
          ...it,
          id: crypto.randomUUID(),
          warrantyUntil: it.durevole ? defaultWarrantyDate() : null,
        }))
      );
    } catch (err) {
      setScanError(err.message);
    } finally {
      setScanning(false);
    }
  }

  function updateScannedItem(id, patch) {
    setScannedItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function removeScannedItem(id) {
    setScannedItems((prev) => prev.filter((it) => it.id !== id));
  }

  async function handleRegisterScanned() {
    if (!scannedItems || scannedItems.length === 0 || registering) return;
    setRegistering(true);
    // le righe non salvate restano in elenco (prima sparivano tutte insieme, anche quelle rifiutate)
    const rimaste = [];
    try {
      for (const item of scannedItems) {
        const amountNum = Number(item.amount);
        if (!item.description.trim() || !Number.isFinite(amountNum) || amountNum <= 0) continue;
        const res = await fetch("/api/expenses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: item.description.trim(), amount: amountNum, warrantyUntil: item.warrantyUntil || null }),
        }).catch(() => null);
        if (!res?.ok) rimaste.push(item);
      }
      setScannedItems(rimaste.length ? rimaste : null);
      if (rimaste.length) avvisaNonSalvato(rimaste.length === 1 ? "una spesa dello scontrino" : `${rimaste.length} spese dello scontrino`);
      await load();
      notifyCapture();
    } finally {
      setRegistering(false);
    }
  }

  // Le ultime spese divise per categoria (la categoria con più soldi per prima; dentro, le più recenti in alto)
  const [gruppiAperti, setGruppiAperti] = useState({});
  const gruppiSpese = (() => {
    const mappa = new Map();
    for (const e of expenses.slice(0, 40)) {
      const cat = categoryOf(e.description, regole);
      const g = mappa.get(cat) || { categoria: cat, righe: [], totale: 0 };
      g.righe.push(e);
      if (e.amount != null && e.kind !== "entrata") g.totale += e.amount;
      mappa.set(cat, g);
    }
    return [...mappa.values()].sort((a, b) => b.totale - a.totale);
  })();

  return (
    <div className="card c4" id="card-spese">
      <div className="card-head">
        <h3 className="card-title"><IconReceipt />Spese</h3>
        <div style={{ display: "flex", gap: "6px" }}>
          <button
            type="button"
            className="scan-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={scanning}
            title="Leggi le spese da una foto di uno scontrino"
          >
            {scanning ? "Leggo…" : <IconCamera />}
          </button>
          <button className="refresh-btn" onClick={() => setAddingExpense((a) => !a)} type="button">
            {addingExpense ? "annulla" : "+ nuova"}
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={handleScanFile}
        />
      </div>
      {scanError && <span className="dim" style={{ fontSize: "12px", color: "var(--red)" }}>{scanError}</span>}
      {scannedItems && (
        <div className="scan-review">
          <div className="scan-review-label">Trovate {scannedItems.length} voci — controlla prima di registrare</div>
          {scannedItems.map((item) => (
            <div className="scan-review-row" key={item.id}>
              <input
                type="text"
                value={item.description}
                onChange={(e) => updateScannedItem(item.id, { description: e.target.value })}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={item.amount}
                onChange={(e) => updateScannedItem(item.id, { amount: e.target.value })}
              />
              {item.warrantyUntil ? (
                <input
                  type="date"
                  className="scan-review-warranty"
                  value={item.warrantyUntil}
                  title="Fino a quando è in garanzia"
                  onChange={(e) => updateScannedItem(item.id, { warrantyUntil: e.target.value || null })}
                />
              ) : (
                <span
                  className="scan-review-warranty-add"
                  role="button"
                  tabIndex={0}
                  aria-label="Aggiungi una scadenza di garanzia"
                  title="Aggiungi una scadenza di garanzia"
                  onClick={() => updateScannedItem(item.id, { warrantyUntil: defaultWarrantyDate() })}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); updateScannedItem(item.id, { warrantyUntil: defaultWarrantyDate() }); } }}
                >
                  🛡️
                </span>
              )}
              <span
                className="expense-remove"
                role="button"
                tabIndex={0}
                aria-label={`Togli «${item.description}» dalla scansione`}
                onClick={() => removeScannedItem(item.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); removeScannedItem(item.id); } }}
              >
                ✕
              </span>
            </div>
          ))}
          <div className="scan-review-actions">
            <button type="button" onClick={handleRegisterScanned} disabled={registering || scannedItems.length === 0}>
              {registering ? "…" : `Registra ${scannedItems.length} spes${scannedItems.length === 1 ? "a" : "e"}`}
            </button>
            <button type="button" className="ghost" onClick={() => setScannedItems(null)} disabled={registering}>
              Annulla
            </button>
          </div>
        </div>
      )}
      {monthPace && <div className="expense-notes"><span className="expense-pace">{monthPace}</span></div>}
      {/* Dove sono finiti i soldi questo mese, per reparto: indovinato dalla
          descrizione (lib/expenseCategories.js), senza modello e senza
          letture in più — solo le spese che la scheda ha già. */}
      {monthByCategory.length > 0 && (
        <div className="expense-cats">
          <button type="button" className="expense-cats-toggle" aria-expanded={showCats} onClick={() => setShowCats((v) => !v)}>
            Budget e confronto per categoria
          </button>
          {showCats && (
            <div className="expense-cats-rows">
              {monthByCategory.map((c) => {
                const prev = lastMonthByCategoryTotal[c.category];
                const budget = budgets[c.category];
                const remaining = budget != null ? budget - c.total : null;
                return (
                  <div className="expense-cat" key={c.category}>
                    <span className="expense-cat-name">{c.category}</span>
                    <span className="expense-cat-bar"><span style={{ width: `${Math.round((c.total / monthByCategory[0].total) * 100)}%` }} /></span>
                    <span className="expense-cat-total-wrap">
                      <span className="expense-cat-total">{fmtEuro(c.total)}</span>
                      {prev > 0 && (
                        <span className={`expense-cat-vs${c.total > prev ? " up" : c.total < prev ? " down" : ""}`} title="Rispetto allo stesso tratto del mese scorso">
                          {c.total > prev ? "▲" : c.total < prev ? "▼" : "="} {fmtEuro(Math.abs(c.total - prev))}
                        </span>
                      )}
                      {editingBudgetCat === c.category ? (
                        <input
                          type="number"
                          step="1"
                          min="0"
                          autoFocus
                          className="expense-budget-input"
                          value={budgetDraft}
                          placeholder="budget €/mese"
                          onChange={(e) => setBudgetDraft(e.target.value)}
                          onBlur={() => commitBudgetEdit(c.category)}
                          onKeyDown={(e) => e.key === "Enter" && commitBudgetEdit(c.category)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      ) : (
                        <span
                          className={`expense-cat-budget${remaining != null && remaining < 0 ? " over" : ""}`}
                          onClick={() => openBudgetEdit(c.category)}
                          title="Budget mensile per questa categoria — clicca per impostarlo"
                        >
                          {remaining != null
                            ? remaining >= 0
                              ? `resta ${fmtEuro(remaining)}`
                              : `sforato di ${fmtEuro(Math.abs(remaining))}`
                            : "🎯 imposta budget"}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {entrateAttive && cashBalance != null && (
        <div className="expense-cash-balance" title="Entrate meno uscite in contanti, da sempre">
          <span className="expense-cash-balance-label">💵 Contanti in cassa</span>
          <span className={`expense-cash-balance-amount${cashBalance < 0 ? " negative" : ""}`}>{fmtEuro(cashBalance)}</span>
        </div>
      )}
      {byPaymentMethod.length > 0 && (
        <div className="expense-payment-methods">
          {byPaymentMethod.map((m) => (
            <span className="expense-payment-method" key={m.method}>
              {m.icon} {fmtEuro(m.total)}
              {m.prev > 0 && (
                <span className={`expense-cat-vs${m.total > m.prev ? " up" : m.total < m.prev ? " down" : ""}`}>
                  {" "}{m.total > m.prev ? "▲" : m.total < m.prev ? "▼" : "="} vs mese scorso
                </span>
              )}
            </span>
          ))}
        </div>
      )}
      {dayBars.some((d) => d.total > 0) && (
        <>
        <span className="expense-bars-et">Ultimi 14 giorni</span>
        <div className="expense-bars" aria-label="Spese degli ultimi 14 giorni">
          {dayBars.map((d) => (
            <span
              key={d.key}
              className={`expense-bar${d.today ? " today" : ""}${d.total === 0 ? " empty" : ""}`}
              style={{ "--h": `${d.pct}%` }}
              title={`${d.label}: ${fmtEuro(d.total)}`}
            />
          ))}
        </div>
        </>
      )}
      {subscriptions.length > 0 && (
        <div className="subs-block">
          <div
            className="subs-toggle"
            role="button"
            tabIndex={0}
            aria-expanded={showSubs}
            onClick={() => setShowSubs((v) => !v)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowSubs((v) => !v); } }}
          >
            <Ico name="repeat" emoji="🔁" /> {subscriptions.length} abbonament{subscriptions.length === 1 ? "o" : "i"} rilevat{subscriptions.length === 1 ? "o" : "i"}
            <span className="dim"> · ~{fmtEuro(subsTotal)}/mese</span>
            <span className="subs-caret">{showSubs ? "▴" : "▾"}</span>
          </div>
          {showSubs && (
            <div className="subs-list">
              {subscriptions.map((s, i) => (
                <div className="subs-row" key={i}>
                  <span className="subs-desc">{s.description}</span>
                  <span className="dim">{s.period}</span>
                  <span className="subs-amount">{fmtEuro(s.amount)}</span>
                  {s.nextDate && (
                    <span className="subs-next" title="Prossimo addebito stimato">→ {fmtNextDate(s.nextDate)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {pendingRemove && (
        <div className="undo-toast" role="status">
          <span>Spesa eliminata{pendingRemove.exp.description ? ` · «${pendingRemove.exp.description}»` : ""}</span>
          <button type="button" onClick={undoRemove}>Annulla</button>
        </div>
      )}
      <div className="spese-divider" />
      <div
        className="card-head expense-toggle-head"
        role="button"
        tabIndex={0}
        aria-expanded={expensesOpen}
        onClick={toggleExpensesOpen}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleExpensesOpen(); } }}
      >
        <h3 className="card-title">Ultime spese</h3>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {!expensesOpen && !loading && (
            <span className="dim expense-summary">
              {expenses.length === 0 ? "nessuna" : `${expenses.length} registrat${expenses.length === 1 ? "a" : "e"}`}
            </span>
          )}
          <span className={`expense-caret${expensesOpen ? " open" : ""}`}>▾</span>
        </div>
      </div>
      <div className="expense-list" hidden={!expensesOpen}>
        {loading && expenses.length === 0 && (
          <>
            <div className="skel skel-row" />
            <div className="skel skel-row" />
            <div className="skel skel-row" />
          </>
        )}
        {!loading && expenses.length === 0 && (
          <span className="dim" style={{ fontSize: "12px" }}>Nessuna spesa ancora — prova a dire "gelato 15 euro"</span>
        )}
        {erroreRegole && <span className="dim" style={{ fontSize: "12px", color: "var(--red)" }}>{erroreRegole}</span>}
        {gruppiSpese.map((g) => (
          <section className="exp-gruppo" key={g.categoria}>
            <h4 className="exp-gruppo-t"><span>{g.categoria}</span><span className="exp-gruppo-n">{g.righe.length} · {fmtEuro(g.totale)}</span></h4>
            <div className="exp-gruppo-righe">
        {(gruppiAperti[g.categoria] ? g.righe : g.righe.slice(0, 6)).map((exp) => (
          <div className={`expense-row${exp.kind === "entrata" ? " entrata" : ""}`} key={exp.id}>
            <div className="expense-info">
              {editingDescId === exp.id ? (
                <input
                  type="text"
                  autoFocus
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  onBlur={() => commitDescEdit(exp.id)}
                  onKeyDown={(e) => e.key === "Enter" && commitDescEdit(exp.id)}
                  className="expense-desc-input"
                />
              ) : (
                <span
                  className="expense-desc"
                  role="button"
                  tabIndex={0}
                  onClick={() => openEditDesc(exp)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEditDesc(exp); } }}
                  title="Clicca per correggere la descrizione"
                >
                  {exp.description}
                </span>
              )}
              <select
                className="expense-cat-chip"
                value={categoryOf(exp.description, regole)}
                onChange={(e) => correggiCategoria(exp, e.target.value)}
                aria-label={`Categoria di ${exp.description}`}
                title={`Cambia categoria: ${APP.nome} se la ricorda per le spese simili`}
              >
                {CATEGORIE.map((c) => <option key={c} value={c}>{c.replace(/^[^\p{L}]+/u, "")}</option>)}
              </select>
              {exp.affectsNetWorth === false && (
                <span className="expense-report-only-tag" title="Solo resoconto — non ha toccato il Polso finanziario">resoconto</span>
              )}
              {editingDateId === exp.id ? (
                <input
                  type="date"
                  autoFocus
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  onBlur={() => commitDateEdit(exp)}
                  className="expense-date-input"
                />
              ) : (
                <span
                  className="expense-when"
                  role="button"
                  tabIndex={0}
                  onClick={() => openEditDate(exp)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEditDate(exp); } }}
                  title="Clicca per spostare su un altro giorno"
                >
                  {fmtWhen(exp.createdAt)}
                </span>
              )}
              {editingWarrantyId === exp.id ? (
                <input
                  type="date"
                  autoFocus
                  value={editWarranty}
                  onChange={(e) => setEditWarranty(e.target.value)}
                  onBlur={() => commitWarrantyEdit(exp.id, editWarranty)}
                  className="expense-date-input"
                />
              ) : exp.warrantyUntil ? (
                <span
                  className="expense-warranty"
                  role="button"
                  tabIndex={0}
                  onClick={() => openEditWarranty(exp)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEditWarranty(exp); } }}
                  title="Garanzia — clicca per modificarla o toglierla"
                >
                  <Ico name="shield" emoji="🛡️" /> {fmtWarranty(exp.warrantyUntil)}
                </span>
              ) : null}
            </div>
            {editingId === exp.id ? (
              <input
                type="number"
                step="0.01"
                min="0"
                autoFocus
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                onBlur={() => commitEdit(exp.id)}
                onKeyDown={(e) => e.key === "Enter" && commitEdit(exp.id)}
                className="expense-amount-input"
              />
            ) : (
              <span
                className={`expense-amount${exp.amount == null ? " missing" : ""}${exp.kind === "entrata" ? " entrata" : ""}`}
                onClick={() => openEdit(exp)}
                title={exp.kind === "entrata" ? "Entrata — clicca per correggere l'importo" : "Clicca per correggere l'importo"}
              >
                {exp.amount != null ? `${exp.kind === "entrata" ? "+ " : ""}${fmtEuro(exp.amount)}` : "manca importo"}
              </span>
            )}
            {/* Quanto pesa questa spesa sul patrimonio — solo sopra l'1%,
                sotto è rumore (un caffè non merita una percentuale). */}
            {exp.amount != null && netWorth > 0 && exp.amount / netWorth >= 0.01 && (
              <span className="expense-networth-pct">{((exp.amount / netWorth) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}% del patrimonio</span>
            )}
            <button type="button" className="expense-remove" onClick={() => handleRemove(exp.id)} aria-label="Elimina spesa">✕</button>
          </div>
        ))}
            </div>
            {g.righe.length > 6 && (
              <button type="button" className="diet-toggle exp-gruppo-altro" onClick={() => setGruppiAperti((o) => ({ ...o, [g.categoria]: !o[g.categoria] }))} aria-expanded={!!gruppiAperti[g.categoria]}>
                {gruppiAperti[g.categoria] ? "Mostra meno" : `Mostra tutte (${g.righe.length})`}
              </button>
            )}
          </section>
        ))}
      </div>
      {addingExpense && (
        <form className="expense-form" onSubmit={handleAdd}>
          {entrateAttive && (
            <div className="expense-kind-toggle">
              <button type="button" className={newKind === "uscita" ? "active" : ""} onClick={() => setNewKind("uscita")}>Spesa</button>
              <button type="button" className={newKind === "entrata" ? "active" : ""} onClick={() => setNewKind("entrata")}>Entrata</button>
            </div>
          )}
          <input type="text" placeholder="Descrizione" value={desc} onChange={(e) => setDesc(e.target.value)} autoFocus />
          <input type="number" step="0.01" min="0" placeholder="€" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button type="button" className="expense-fx-toggle" onClick={() => setShowFx((v) => !v)} title="Convertire da un'altra valuta" aria-label="Convertire da un'altra valuta">🌍</button>
          <button type="submit" disabled={saving} title="Aggiungi spesa" aria-label="Aggiungi spesa">+</button>
          <label className="expense-report-only" title="Non tocca il Polso finanziario — solo un promemoria di quanto hai speso">
            <input type="checkbox" checked={reportOnly} onChange={(e) => setReportOnly(e.target.checked)} />
            solo resoconto, non toccare il patrimonio
          </label>
          {newKind === "uscita" && (
            <label className="expense-report-only" title="Segna la tua quota nelle spese e aggiunge il credito verso gli altri nei debiti">
              <input type="checkbox" checked={showSplit} onChange={(e) => setShowSplit(e.target.checked)} />
              dividi con altri
            </label>
          )}
          {showSplit && newKind === "uscita" && (() => {
            const prev = calcolaDivisione({ totale: parseFloat(amount), persone: splitWith, includiMe: splitIncludeMe });
            return (
              <div className="expense-fx-panel" style={{ flexDirection: "column", alignItems: "stretch", gap: 6 }}>
                <input
                  type="text"
                  placeholder="Con chi? (es. Marco, Giulia)"
                  value={splitWith}
                  onChange={(e) => setSplitWith(e.target.value)}
                />
                <label className="expense-report-only" style={{ margin: 0 }}>
                  <input type="checkbox" checked={splitIncludeMe} onChange={(e) => setSplitIncludeMe(e.target.checked)} />
                  includi anche la mia quota
                </label>
                {prev && (
                  <span className="dim" style={{ fontSize: 13 }}>
                    {prev.miaQuota > 0 ? `Tu: ${fmtEuro(prev.miaQuota)} · ` : ""}
                    {prev.quote.map((q) => `${q.persona}: ${fmtEuro(q.importo)}`).join(" · ")}
                  </span>
                )}
              </div>
            );
          })()}
          {showFx && (
            <div className="expense-fx-panel">
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="importo"
                value={fxAmount}
                onChange={(e) => setFxAmount(e.target.value)}
              />
              <select value={fxCurrency} onChange={(e) => setFxCurrency(e.target.value)}>
                <option value="USD">USD $</option>
                <option value="GBP">GBP £</option>
                <option value="CHF">CHF</option>
                <option value="JPY">JPY ¥</option>
              </select>
              <button type="button" onClick={handleConvertFx} disabled={!fxAmount.trim() || convertingFx}>
                {convertingFx ? "…" : "→ €"}
              </button>
              {fxError && <span className="expense-fx-error">{fxError}</span>}
            </div>
          )}
        </form>
      )}
      <div className="expense-export">
        <span className="dim">Scarica in un foglio:</span>
        <a href="/api/export/spese?mese=corrente" download>questo mese</a>
        <a href="/api/export/spese?mese=scorso" download>mese scorso</a>
      </div>
    </div>
  );
}
