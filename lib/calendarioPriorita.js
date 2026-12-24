// Parola chiave prioritaria sul calendario ("Jarvis" o "!" nel titolo/note):
// qualsiasi evento marcato con Jarvis (es. "[Jarvis] Dentista", "Jarvis: Call", "#jarvis")
// viene messo in evidenza nei riepiloghi, negli Spunti della Home e nella vista Calendario.
// Logica pura: zero rete, zero AI.

const RE_TAG_JARVIS = /(?:^|[\s([{#-])jarvis(?:$|[\s)\]}:,-])/i;
const RE_PREFISSO_EXCL = /^\s*(?:\[!\s*\]|!+)\s+/;
const RE_PULISCI_TAG = /^\s*(?:\[\s*jarvis\s*\]|\(\s*jarvis\s*\)|#jarvis\b|jarvis\s*[:\-–—]|!+|\[\s*!\s*\])\s*/i;
const RE_PULISCI_CODA = /\s*(?:\[\s*jarvis\s*\]|\(\s*jarvis\s*\)|#jarvis\b)\s*$/i;

export function eEventoPrioritarioJarvis(evento) {
  if (!evento) return false;
  const titolo = typeof evento === "string" ? evento : String(evento.title || evento.titolo || "");
  const note = typeof evento === "string" ? "" : String(evento.notes || evento.description || "");
  return RE_TAG_JARVIS.test(titolo) || RE_PREFISSO_EXCL.test(titolo) || RE_TAG_JARVIS.test(note);
}

export function pulisciTitoloPrioritario(titolo) {
  const s = String(titolo || "").trim();
  if (!s) return "";
  const pulito = s.replace(RE_PULISCI_TAG, "").replace(RE_PULISCI_CODA, "").replace(/\s+/g, " ").trim();
  return pulito || s;
}

export function filtraEventiPrioritari(eventi = []) {
  return (Array.isArray(eventi) ? eventi : []).filter(eEventoPrioritarioJarvis);
}

export function ordinaEventiConPriorita(eventi = []) {
  const lista = Array.isArray(eventi) ? [...eventi] : [];
  return lista.sort((a, b) => {
    const pa = eEventoPrioritarioJarvis(a) ? 0 : 1;
    const pb = eEventoPrioritarioJarvis(b) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const ta = a?.start ? new Date(a.start).getTime() : Infinity;
    const tb = b?.start ? new Date(b.start).getTime() : Infinity;
    return (Number.isFinite(ta) ? ta : Infinity) - (Number.isFinite(tb) ? tb : Infinity);
  });
}
