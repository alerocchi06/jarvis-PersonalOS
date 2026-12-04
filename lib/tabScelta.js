"use client";

// Il terzo posto della barra in basso (telefono) lo sceglie l'utente: di serie è Soldi, ma durante gli esami può essere
// Università (Apple consiglia 3–5 schede: le altre stanno in "Altro", a due tocchi). La scelta si fa da Altro e resta su
// questo dispositivo. Chi esce dalla barra compare in Altro.
import { useEffect, useState } from "react";

const CHIAVE = "jarvis:tab-scelta";
const EVENTO = "jarvis:tab-scelta";
export const TAB_DI_SERIE = "finanze";
// le schermate che possono stare al terzo posto (Oggi, Corpo, Task e Altro restano fissi)
export const SCELTE_TAB = ["finanze", "universita", "incarichi", "news", "notifiche", "agenti", "review"];

export function leggiTabScelta() {
  try {
    const v = localStorage.getItem(CHIAVE);
    return SCELTE_TAB.includes(v) ? v : TAB_DI_SERIE;
  } catch {
    return TAB_DI_SERIE;
  }
}

export function scegliTab(id) {
  const v = SCELTE_TAB.includes(id) ? id : TAB_DI_SERIE;
  try { if (v === TAB_DI_SERIE) localStorage.removeItem(CHIAVE); else localStorage.setItem(CHIAVE, v); } catch {}
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: v }));
}

// La scelta attuale; di serie finché la pagina non è nel browser (stesso disegno sul server e al primo giro sul telefono)
export function useTabScelta() {
  const [tab, setTab] = useState(TAB_DI_SERIE);
  useEffect(() => {
    setTab(leggiTabScelta());
    const su = (e) => setTab(e.detail || leggiTabScelta());
    window.addEventListener(EVENTO, su);
    return () => window.removeEventListener(EVENTO, su);
  }, []);
  return tab;
}
