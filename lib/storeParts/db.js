// Base comune di tutti i moduli dati: l'utente e il client Supabase.
// Il modulo viene importato solo da codice server: usa la chiave di
// servizio, che non deve mai finire in un componente client.
import { nelGiro } from "@/lib/giro";
import { createClient } from "@supabase/supabase-js";
import { fetchT } from "@/lib/fetchTimeout";

import { USER_ID } from "@/lib/storeParts/user";

export { USER_ID };

// Le letture uguali dentro un pacchetto (/api/insieme) si fanno una volta sola: vedi lib/giro.js.
export { inUnGiro, domandeDelGiro } from "@/lib/giro";

// Le letture (GET) sono sicure da ripetere: un errore passeggero di rete, un
// 5xx o l'orologio di Supabase un secondo indietro ("JWT issued at future")
// facevano fallire una pagina intera per niente. Le scritture NON si
// ripetono mai da qui: potrebbero duplicarsi.
function fetchWithRetry(input, init) {
  const method = (init?.method || (typeof input !== "string" && input?.method) || "GET").toUpperCase();
  const retriable = method === "GET" || method === "HEAD";
  return nelGiro(input, init, (i, o) => leggiConRiprova(i, o, retriable));
}

async function leggiConRiprova(input, init, retriable) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchT(input, init);
      if (!retriable || attempt >= 2) return res;
      if (res.status >= 500) {
        // riprova
      } else if (res.status === 401) {
        const text = await res.clone().text().catch(() => "");
        if (!/issued at future/i.test(text)) return res;
      } else {
        return res;
      }
    } catch (err) {
      if (!retriable || attempt >= 2) throw err;
    }
    await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
  }
}

export function client() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
    global: { fetch: fetchWithRetry },
  });
}
