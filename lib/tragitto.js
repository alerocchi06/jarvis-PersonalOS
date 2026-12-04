// Il tempo di viaggio fra due impegni (dic 2026, idea 33 approvata dall'utente). Nel calendario, fra due impegni dello stesso giorno
// in posti diversi, compare quanto ci vuole a piedi e in auto (OpenStreetMap, gratis: lib/tragittoServer.js) e se il tempo fra
// i due basta. I mezzi pubblici di Milano non si possono stimare gratis: per questo solo piedi e auto.
// Qui la parte PURA: da quali impegni ricavare un luogo e quali coppie controllare (tests/tragitto.test.mjs).

const NON_MAPPA = /^(aula|online|zoom|meet|google meet|teams|skype|telefono|call|chiamata)\b|https?:\/\//i;

/** Il luogo di un impegno, o null: il campo location (calendari esterni) o la parte del titolo dopo " — " o " · " (impegni propri). */
export function luogoDi(evento) {
  let l = typeof evento?.location === "string" ? evento.location.trim() : "";
  if (!l && typeof evento?.title === "string") {
    const m = /\s[—·]\s([^—·]+)$/.exec(evento.title);
    if (m) l = m[1].trim();
  }
  if (!l || l.length < 3 || NON_MAPPA.test(l)) return null;
  return l.slice(0, 120);
}

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Le coppie di impegni consecutivi (a orario, nello stesso giorno) con due luoghi diversi: [{ dopo, da, a, minuti }], dove `dopo` è
 * l'evento d'arrivo (per sapere dove mostrare la riga) e `minuti` il tempo libero fra la fine del primo e l'inizio del secondo.
 */
export function coppieDaControllare(eventi = []) {
  const ordinati = eventi.filter((e) => e?.start && !e.allDay).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  // si confronta con l'ultimo impegno CHE HA UN LUOGO: una telefonata in mezzo si fa ovunque, non cambia dove sei
  const out = [];
  let prima = null;
  for (const dopo of ordinati) {
    const a = luogoDi(dopo);
    if (!a) continue;
    const da = prima ? luogoDi(prima) : null;
    if (da && norm(da) !== norm(a)) {
      const minuti = Math.round((Date.parse(dopo.start) - Date.parse(prima.end || prima.start)) / 60000);
      // con più di 4 ore in mezzo il viaggio non è un problema; se si sovrappongono lo dice già il ⚠ delle sovrapposizioni
      if (minuti >= 0 && minuti <= 4 * 60) out.push({ dopo, da, a, minuti });
    }
    prima = dopo;
  }
  return out;
}

/** Cosa scrivere fra i due impegni: { testo, stretto } — stretto se nemmeno in auto si arriva in tempo. */
export function esitoTragitto({ piedi = null, auto = null } = {}, minutiLiberi) {
  const parti = [];
  if (piedi != null) parti.push(`${piedi} min a piedi`);
  if (auto != null) parti.push(`${auto} in auto`);
  if (!parti.length) return null;
  // solo spostamenti in città: oltre 2 ore d'auto è un viaggio (o un evento che si segue da lontano, come una gara in TV),
  // non il tempo fra due impegni — trovato provandolo: "9012 min a piedi" fra Milano e una gara negli Emirati
  if ((auto != null && auto > 120) || (auto == null && piedi > 180)) return null;
  const migliore = Math.min(...[piedi, auto].filter((x) => x != null));
  const stretto = minutiLiberi != null && migliore > minutiLiberi;
  return { testo: parti.join(" · ") + (stretto ? ` — hai solo ${Math.max(0, minutiLiberi)} min` : ""), stretto };
}
