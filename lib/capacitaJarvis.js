// Diagnosi rapida delle capacità attive (ispirata a adewaskar/jarvis e OpenJarvis):
// rileva voce locale Mac, Obsidian, microfono e stato del motore AI di casa.
// Pura, zero rete e zero chiamate AI.

export function formattaLatenza(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return "";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}

export function rilevaCapacitaBrowser(win) {
  const h = win?.webkit?.messageHandlers;
  return {
    appMac: Boolean(h?.voceV2 || h?.jarvisMac),
    voceMac: Boolean(h?.voceV2 || h?.voceMac),
    obsidianMac: Boolean(h?.memoriaMac),
    microfonoWeb: Boolean(win && (win.SpeechRecognition || win.webkitSpeechRecognition)),
    voceInPausa: Boolean(win?.jarvisVoceInPausa),
  };
}

export function riepilogoCapacita({ browser = null, locale = null, macOnline = false } = {}) {
  const out = [];
  if (browser?.voceMac) out.push("Voce Mac");
  if (browser?.obsidianMac) out.push("Obsidian");
  if (locale?.configurata) {
    if (locale.online) {
      const ms = formattaLatenza(locale.latenzaMs);
      out.push(ms ? `AI di casa (${ms})` : "AI di casa");
    } else {
      out.push("AI di casa spenta (cloud)");
    }
  }
  if (macOnline) out.push("Bot Mac");
  if (!browser?.appMac && browser?.microfonoWeb) out.push("Microfono web");
  return out;
}
