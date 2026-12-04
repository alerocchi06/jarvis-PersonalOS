// Il tempo di viaggio fra due luoghi (dic 2026, idea 33), con i servizi GRATUITI di OpenStreetMap: Nominatim trova il luogo,
// i server OSRM di openstreetmap.de calcolano il percorso a piedi e in auto. Nessuna chiave. Si manda SOLO il testo del luogo
// (mai nomi o altro dell'utente) e un identificativo generico, come chiedono le regole di Nominatim (al massimo una ricerca al
// secondo: qui una alla volta e con la memoria). I risultati restano in memoria 24 ore e, sul server Vercel, nella cache dei fetch.
import { fetchT } from "@/lib/fetchTimeout";

const UA = { "User-Agent": "Jarvis-app-personale/1.0 (uso personale, poche richieste)", "Accept-Language": "it" };
const UN_GIORNO = 24 * 3600;
const memoria = new Map();   // chiave → { at, valore }
const ricorda = (k, v) => { memoria.set(k, { at: Date.now(), valore: v }); if (memoria.size > 500) memoria.delete(memoria.keys().next().value); return v; };
const ricordato = (k) => { const m = memoria.get(k); return m && Date.now() - m.at < UN_GIORNO * 1000 ? m : null; };

let coda = Promise.resolve();   // le ricerche su Nominatim una alla volta, a un secondo di distanza
function inCoda(lavoro) {
  const turno = coda.then(lavoro, lavoro);
  coda = turno.then(() => new Promise((r) => setTimeout(r, 1100)), () => new Promise((r) => setTimeout(r, 1100)));
  return turno;
}

/** { lat, lon } del luogo, o null. Senza limitarsi all'Italia: con il limite "United Arab Emirates" (una gara in TV) finiva su una via
 *  omonima di Roma. Gli indirizzi italiani hanno la città dentro e si trovano lo stesso. */
export async function dove(luogo) {
  const k = `geo2|${luogo.toLowerCase()}`;
  const m = ricordato(k);
  if (m) return m.valore;
  return inCoda(async () => {
    const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: luogo, format: "jsonv2", limit: "1" })}`;
    const r = await fetchT(url, { headers: UA, next: { revalidate: UN_GIORNO } });
    if (!r.ok) throw new Error(`nominatim ${r.status}`);
    const [primo] = await r.json();
    return ricorda(k, primo ? { lat: Number(primo.lat), lon: Number(primo.lon) } : null);
  });
}

async function minuti(profilo, a, b) {
  const url = `https://routing.openstreetmap.de/routed-${profilo}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`;
  const r = await fetchT(url, { headers: UA, next: { revalidate: UN_GIORNO } });
  if (!r.ok) return null;
  const d = await r.json();
  const sec = d?.routes?.[0]?.duration;
  return Number.isFinite(sec) ? Math.max(1, Math.round(sec / 60)) : null;
}

/** { piedi, auto } in minuti fra due luoghi scritti a parole, o null se uno dei due non si trova. */
export async function tempoFra(da, a) {
  const k = `via2|${da.toLowerCase()}|${a.toLowerCase()}`;
  const m = ricordato(k);
  if (m) return m.valore;
  const [p, q] = [await dove(da), await dove(a)];
  if (!p || !q) return ricorda(k, null);
  const [piedi, auto] = await Promise.all([minuti("foot", p, q).catch(() => null), minuti("car", p, q).catch(() => null)]);
  return ricorda(k, piedi == null && auto == null ? null : { piedi, auto });
}
