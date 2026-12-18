// Base comune di tutti i moduli dati: l'utente e il client Supabase.
// Il modulo viene importato solo da codice server: usa la chiave di
// servizio, che non deve mai finire in un componente client.
import { nelGiro } from "../giro.js";
import { createClient } from "@supabase/supabase-js";
import { fetchT } from "../fetchTimeout.js";

import { USER_ID } from "./user.js";

export { USER_ID };

// Le letture uguali dentro un pacchetto (/api/insieme) si fanno una volta sola: vedi lib/giro.js.
export { inUnGiro, domandeDelGiro } from "../giro.js";

// Le letture (GET) sono sicure da ripetere: un errore passeggero di rete, un
// 5xx, un 429 o l'orologio di Supabase un secondo indietro ("JWT issued at future")
// facevano fallire una pagina intera per niente. Le scritture NON si
// ripetono mai da qui: potrebbero duplicarsi.
function fetchWithRetry(input, init) {
  const method = (init?.method || (typeof input !== "string" && input?.method) || "GET").toUpperCase();
  const retriable = method === "GET" || method === "HEAD";
  return nelGiro(input, init, (i, o) => leggiConRiprova(i, o, retriable));
}

export async function leggiConRiprova(input, init, retriable, { fetchImpl = fetchT, delayMs = (attempt) => 250 * (attempt + 1) } = {}) {
  const MAX_TENTATIVI = 3;
  for (let attempt = 0; attempt < MAX_TENTATIVI; attempt++) {
    const ultimo = attempt === MAX_TENTATIVI - 1;
    try {
      const res = await fetchImpl(input, init);
      if (!retriable || ultimo) return res;
      if (res.status >= 500 || res.status === 429) {
        // Chiudiamo il corpo prima di riprovare per non lasciare socket appesi.
        res.body?.cancel?.().catch(() => {});
      } else if (res.status === 401) {
        const text = await res.clone().text().catch(() => "");
        if (!/issued at future/i.test(text)) return res;
        res.body?.cancel?.().catch(() => {});
      } else {
        return res;
      }
    } catch (err) {
      if (!retriable || ultimo) throw err;
    }
    const attesa = delayMs(attempt);
    if (attesa > 0) await new Promise((r) => setTimeout(r, attesa));
  }
}

let cachedClient = null;
let cachedKey = null;

// Riutilizza una sola istanza per coppia (url, chiave): evita decine di
// allocazioni a vuoto per ogni pagina, ma si rigenera se cambiano le env.
export function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cacheKey = `${url || ""}\0${key || ""}`;
  if (cachedClient && cachedKey === cacheKey) return cachedClient;
  const next = createClient(url, key, {
    auth: { persistSession: false },
    global: { fetch: fetchWithRetry },
  });
  cachedClient = next;
  cachedKey = cacheKey;
  return cachedClient;
}
