"use client";

import { useEffect, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";
import SceltaPasto from "./SceltaPasto";
import { partiPasto, scelteComplete, testoDelPasto } from "@/lib/dietaScelte";

// Su iPhone le notifiche non mostrano tasti: toccandola l'app si apre con
// ?quick=... e qui compare la stessa azione, a un tocco. Su Android i tasti
// sotto la notifica fanno il lavoro da soli (public/sw.js) e qui non si passa.
async function post(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
}

export default function QuickActionPrompt({ action, onClose }) {
  const [status, setStatus] = useState("idle"); // idle | working | done | error
  useEffect(() => {
    if (status !== "done") return undefined;
    const t = setTimeout(onClose, 1400);
    return () => clearTimeout(t);
  }, [status, onClose]);
  const [mealDone, setMealDone] = useState(false);
  const [medDone, setMedDone] = useState(false);
  const [scelteMeal, setScelteMeal] = useState({});
  // tutti gli useState stanno SOPRA questa uscita: con uno sotto, toccando la notifica l'intera app si rompeva
  if (!action) return null;

  const medicines = Array.isArray(action.medicines) ? action.medicines.filter((m) => typeof m === "string") : [];
  const meal = action.meal && typeof action.meal.description === "string" ? action.meal : null;
  async function confirmMedicines() {
    setStatus("working");
    try {
      await post("/api/medicines", { names: medicines, taken: true });
      setMedDone(true);
      setStatus(meal && !mealDone ? "idle" : "done");
      notifyCapture();
    } catch {
      setStatus("error");
    }
  }

  async function confirmMeal() {
    setStatus("working");
    try {
      await post("/api/nutrition/estimate", { description: testoDelPasto(meal.description, scelteMeal, meal.key), dietTotalKcal: meal.totalKcal, dietMealKey: meal.key });
      setMealDone(true);
      setStatus(medicines.length > 0 && !medDone ? "idle" : "done");
      notifyCapture();
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="quick-prompt" role="dialog" aria-modal="true" aria-label="Promemoria">
      {status === "done" ? (
        <p className="quick-prompt-title">✓ Fatto</p>
      ) : (
        <>
          {medicines.length > 0 && !medDone && (
            <div className="quick-prompt-block">
              <p className="quick-prompt-title">Le hai prese?</p>
              <p className="quick-prompt-text">{medicines.join(", ")}</p>
              <button type="button" className="quick-prompt-btn" onClick={confirmMedicines} disabled={status === "working"}>
                Sì, segna come prese
              </button>
            </div>
          )}
          {meal && !mealDone && (
            <div className="quick-prompt-block">
              <p className="quick-prompt-title">Registro il pasto?</p>
              <p className="quick-prompt-text">{meal.description}</p>
              <SceltaPasto testo={meal.description} chiave={meal.key} scelte={scelteMeal} onScegli={(i, j) => setScelteMeal((s) => ({ ...s, [i]: j }))} />
              <button type="button" className="quick-prompt-btn" onClick={confirmMeal} disabled={status === "working" || !scelteComplete(partiPasto(meal.description, meal.key), scelteMeal)}>
                {status === "working" ? "Un attimo…" : scelteComplete(partiPasto(meal.description, meal.key), scelteMeal) ? "Sì, registra" : "Scegli cosa mangi"}
              </button>
            </div>
          )}
          {status === "error" && <p className="quick-prompt-error">Non sono riuscito, riprova.</p>}
          <button type="button" className="quick-prompt-skip" onClick={onClose}>Non ora</button>
        </>
      )}
    </div>
  );
}
