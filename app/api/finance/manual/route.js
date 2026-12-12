import { NextResponse } from "next/server";
import { updateState, readDebts } from "@/lib/store";
import { conservaStoricoCarta } from "@/lib/cartaEsclusa";
import { getTodayKey } from "@/lib/date";

const TYPES = ["liquidita", "investito", "debito", "escluso"];

// Istantanea inserita a mano, senza foglio e senza modello: chi non tiene
// un file esterno può scrivere i numeri direttamente qui. Stessa forma
// dell'istantanea estratta dal foglio (Parte 5.8) — la scheda non sa e non
// deve sapere da dove viene.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const categories = Array.isArray(body?.categories) ? body.categories : null;

  if (!categories || categories.length === 0) {
    return NextResponse.json({ error: "servono una o più categorie" }, { status: 400 });
  }

  const clean = [];
  for (const c of categories) {
    const name = typeof c?.name === "string" ? c.name.trim() : "";
    const value = Number(c?.value);
    const type = TYPES.includes(c?.type) ? c.type : null;
    if (!name || !Number.isFinite(value) || value < 0 || !type) {
      return NextResponse.json({ error: `voce non valida: "${c?.name ?? ""}"` }, { status: 400 });
    }
    clean.push({ name, value, type });
  }

  // "escluso" si vede nella scheda come le altre voci ma non entra nella
  // somma — per soldi già destinati a qualcosa (es. accantonati per un
  // acquisto) che non è onesto contare come patrimonio libero.
  //
  // I saldi di Debiti e crediti (Anna, Luigi...) non sono tra le
  // categorie scritte qui — vivono nella loro tabella, mostrati per nome
  // nella casella Debiti (ScreenFinanze.js). Senza sommarli qui, ogni
  // salvataggio manuale del patrimonio azzererebbe silenziosamente
  // l'effetto che i debiti hanno sul totale (applyDebtNetWorthDelta lo
  // sposta ad ogni movimento, ma un ricalcolo pulito come questo lo
  // perderebbe di nuovo) — capitato davvero durante un test, da lì questo
  // controllo.
  const debts = await readDebts();
  const debtsNet = debts.reduce((sum, d) => sum + d.saldo, 0);
  const netWorth =
    clean.reduce((sum, c) => {
      if (c.type === "debito") return sum - c.value;
      if (c.type === "escluso") return sum;
      return sum + c.value;
    }, 0) + debtsNet;

  const snapshot = {
    id: crypto.randomUUID(),
    extractedAt: new Date().toISOString(),
    netWorth,
    currency: "EUR",
    referenceDate: null,
    categories: clean,
    note: "",
    source: "manuale",
  };

  await updateState((state) => {
    const snapshots = state.finance?.snapshots || [];
    const ultima = snapshots.reduce((a, b) => (!a || b.extractedAt > a.extractedAt ? b : a), null);
    snapshot.categories = conservaStoricoCarta(clean, ultima?.categories, getTodayKey().slice(0, 7));
    return { ...state, finance: { ...state.finance, snapshots: [...snapshots, snapshot] } };
  });

  return NextResponse.json({ snapshot });
}
