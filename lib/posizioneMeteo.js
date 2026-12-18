"use client";
import { useSyncExternalStore } from "react";
import { APP } from "@/lib/app";

const key = "jarvis:posizione-meteo";
const manuale = { auto: false, punto: null, stato: "manuale" };
const listeners = new Set();
let stato = manuale, timer, id = 0, scadenza = 0;
function aggiorna(next) {
  stato = next;
  listeners.forEach(fn => fn());
}
function cerca() {
  if (!stato.auto || document.hidden || Date.now() < scadenza) return;
  const n = ++id;
  scadenza = Infinity;
  aggiorna({ ...stato, stato: "ricerca" });
  function fine(punto, errore = "assente") {
    if (n !== id) return;
    clearTimeout(timer);
    id++;
    scadenza = Date.now() + 1800000;
    aggiorna({ auto: true, punto, errore: punto ? null : errore, stato: punto ? "locale" : "ripiego", giro: Date.now() });
    clearTimeout(timer);
    timer = setTimeout(cerca, 1800100);
  }
  timer = setTimeout(() => fine(null, "tempo"), 35000);
  try {
    const mac = window.webkit?.messageHandlers?.meteoMac;
    if (mac) {
      mac.postMessage("zona").then(p => {
        if (!Number.isFinite(p?.latitude) || !Number.isFinite(p?.longitude)) return fine(null);
        fine({ latitude: Number(p.latitude.toFixed(1)), longitude: Number(p.longitude.toFixed(1)) });
      }, e => fine(null, String(e).includes("negata") ? "negata" : "assente"));
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      fine({ latitude: Number(coords.latitude.toFixed(1)), longitude: Number(coords.longitude.toFixed(1)) });
    }, e => fine(null, e?.code === 1 ? "negata" : "assente"), { enableHighAccuracy: false, maximumAge: 600000, timeout: 12000 });
  } catch { fine(null); }
}
function applica(auto) {
  id++;
  clearTimeout(timer);
  scadenza = 0;
  aggiorna(auto ? { ...manuale, auto, stato: "ricerca" } : manuale);
  if (auto) cerca();
}
export function impostaPosizione(auto) {
  if (APP.id !== "jarvis") return;
  try { localStorage.setItem(key, auto ? "1" : "0"); } catch {}
  applica(auto);
}
function sincronizza(e) {
  if (e.key === key || e.key === null) applica(e.newValue === "1");
}
function ascolta(fn) {
  if (APP.id !== "jarvis") return () => {};
  listeners.add(fn);
  if (listeners.size === 1) {
    window.addEventListener("storage", sincronizza);
    document.addEventListener("visibilitychange", cerca);
    try { if (localStorage.getItem(key) === "1") applica(true); } catch {}
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.removeEventListener("storage", sincronizza);
      document.removeEventListener("visibilitychange", cerca);
      applica(false);
    }
  };
}
export function usePosizioneMeteo() {
  return useSyncExternalStore(ascolta, () => stato, () => manuale);
}
