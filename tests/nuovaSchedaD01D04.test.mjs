// Mark XIV.1 (D01–D03): prototipo Nuova Scheda essenziale (Variante A/B, schermo condiviso, Spunti spenti, logout).
import { test } from "node:test";
import assert from "node:assert/strict";
import { preparaStatoNuovaScheda } from "../lib/nuovaScheda.js";

test("D01/D03: Variante A e B, schermo condiviso, Spunti spenti, logout e server irraggiungibile", () => {
  const a = preparaStatoNuovaScheda({ variante: "A" });
  assert.equal(a.variante, "A");
  assert.equal(a.azionePrincipale.etichetta, "Riprendi");

  const b = preparaStatoNuovaScheda({ variante: "B" });
  assert.equal(b.variante, "B");
  assert.ok(b.impegnoVisibile);

  // Schermo condiviso nasconde dettagli privati e impegno
  const priv = preparaStatoNuovaScheda({ variante: "B", schermoCondiviso: true });
  assert.equal(priv.mostraDatiPersonali, false);
  assert.equal(priv.impegnoVisibile, null);
  assert.equal(priv.azionePrincipale.etichetta, "Nuova richiesta");

  // Spunti spenti → niente ripresa, offre Nuova richiesta
  const noSpunti = preparaStatoNuovaScheda({ variante: "A", spuntiAttivi: false });
  assert.equal(noSpunti.azionePrincipale.etichetta, "Nuova richiesta");

  // Dopo uscita nessun dato personale
  const uscito = preparaStatoNuovaScheda({ autenticato: false });
  assert.equal(uscito.mostraDatiPersonali, false);
  assert.equal(uscito.impegnoVisibile, null);
  assert.equal(uscito.azionePrincipale.href, "/login");

  // Server irraggiungibile
  const offline = preparaStatoNuovaScheda({ serverRaggiungibile: false });
  assert.equal(offline.statoConnessione, "offline");
  assert.equal(offline.impegnoVisibile, null);
});
