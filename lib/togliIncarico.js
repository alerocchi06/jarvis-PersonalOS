"use client";

// Togliere un incarico (ricerca, azione, offerta da seguire): sparisce subito dallo schermo; se il server rifiuta la cancellazione,
// `ripristina()` lo rimette e compare l'avviso. Prima spariva solo dallo schermo e restava attivo sul server, senza dirlo.
import { avvisaNonSalvato } from "./avviso";

export function togliIncarico(id, ripristina, cosa = "la cancellazione") {
  return fetch(`/api/assignments/${id}`, { method: "DELETE" })
    .then((r) => { if (!r.ok) throw new Error("fallito"); })
    .catch(() => { ripristina?.(); avvisaNonSalvato(cosa); });
}
