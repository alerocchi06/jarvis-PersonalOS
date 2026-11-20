"use client";

// Modalità silenziosa (item 69): nasconde con una sfocatura i numeri di
// finanze e salute con un tocco solo — utile quando qualcun altro guarda
// lo schermo. Solo lato client, per dispositivo (localStorage): non è un
// dato del profilo, è una preferenza del momento, non ha senso
// sincronizzarla tra i dispositivi né passare dal database per lei.
const KEY = "jarvis:privacy-mode";
export const PRIVACY_MODE_EVENT = "jarvis:privacy-mode-change";

export function getPrivacyMode() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setPrivacyMode(on) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
  document.body.classList.toggle("privacy-mode", on);
  window.dispatchEvent(new CustomEvent(PRIVACY_MODE_EVENT, { detail: { on } }));
}

// Applica subito la classe al body appena il modulo viene importato lato
// client (prima ancora che un componente monti), altrimenti la scheda
// mostrerebbe per un attimo i numeri prima che React applichi lo stato.
export function initPrivacyMode() {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("privacy-mode", getPrivacyMode());
}
