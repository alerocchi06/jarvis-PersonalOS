// Mark XX (Blocco J · J01–J04): laboratorio di miglioramento controllato in copia isolata.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REGRESSIONE_EXCEL_VOTO_VUOTO,
  verificaIndipendenteOutput,
  valutaPropostaInCopiaIsolata,
} from "../lib/laboratorioMiglioramento.js";

test("J01/J03: il controllo indipendente boccia sia il bug originale sia una correzione plausibile ma errata (voto=0)", () => {
  // Bug originale: 6 (crediti) finito nel voto
  const bugOriginale = [
    { esame: "Fisica", voto: 6, crediti: null },
    { esame: "Analisi 1", voto: 28, crediti: 10 },
  ];
  assert.equal(verificaIndipendenteOutput(bugOriginale).approvata, false);

  // Correzione plausibile ma errata: mette 0 al posto di null per far passare un controllo numerico
  const plausibileMaErrata = valutaPropostaInCopiaIsolata({
    statoPrincipale: REGRESSIONE_EXCEL_VOTO_VUOTO.inputSintetico,
    proposta: { id: "fix-finto-zero", fileToccati: 1, rischi: ["nasconde voto mancante"] },
    eseguiSuCopia: (righe) => righe.map((r) => ({ ...r, voto: r.voto ?? 0 })),
  });
  assert.equal(plausibileMaErrata.approvataDalControllo, false);
  assert.equal(plausibileMaErrata.motivoBocciatura, "valore_voto_inventato_o_scambiato");
  assert.equal(plausibileMaErrata.pubblicazioneAutonoma, false);
  assert.equal(plausibileMaErrata.richiedeRevisioneUmana, true);
});

test("J02/J04: approva solo la correzione corretta, lascia invariata la copia principale e non pubblica mai da solo", () => {
  const principale = structuredClone(REGRESSIONE_EXCEL_VOTO_VUOTO.inputSintetico);
  const prima = JSON.stringify(principale);

  const valida = valutaPropostaInCopiaIsolata({
    statoPrincipale: principale,
    proposta: { id: "fix-coordinate-celle", fileToccati: 1, costoStimatoUsd: 0 },
    eseguiSuCopia: (righe) => {
      // Anche se il codice mutasse la copia, la copia principale non deve cambiare
      righe.push({ esame: "Temp", voto: null, crediti: 0 });
      righe.pop();
      return righe.map((r) => ({ esame: r.esame, voto: r.voto, crediti: r.crediti }));
    },
  });

  assert.equal(valida.approvataDalControllo, true);
  assert.equal(valida.pubblicazioneAutonoma, false);
  assert.equal(valida.richiedeRevisioneUmana, true);
  assert.equal(JSON.stringify(principale), prima, "la copia principale resta completamente invariata");
});
