import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classificaConfermaVocale,
  testoRichiestaConferma,
  creaAttesaConferma,
  eConfermaAttiva,
} from "../lib/voceConferma.js";

test("classificaConfermaVocale riconosce conferme naturali in italiano", () => {
  for (const ok of ["sì", "si", "Sì, procedi", "ok vai", "va bene grazie", "confermo", "fallo pure", "salvale tutte", "spostalo"]) {
    assert.equal(classificaConfermaVocale(ok), "si", ok);
  }
});

test("classificaConfermaVocale riconosce rifiuti e annullamenti naturali", () => {
  for (const no of ["no", "no grazie", "annulla", "lascia stare", "non farlo", "non salvare", "fermati", "negativo"]) {
    assert.equal(classificaConfermaVocale(no), "no", no);
  }
});

test("classificaConfermaVocale non conferma mai per sbaglio domande o frasi ambigue", () => {
  for (const altro of ["", "che ore sono", "sì ma prima dimmi il meteo di domani a Milano", "forse dopo", "a".repeat(80)]) {
    assert.equal(classificaConfermaVocale(altro), "altro", altro);
  }
});

test("creaAttesaConferma rispetta la scadenza di sicurezza", () => {
  const t0 = 1_700_000_000_000;
  const attesa = creaAttesaConferma({ descrizione: "Salvo 3 cose", ttlMs: 30000, now: t0 });
  assert.equal(eConfermaAttiva(attesa, t0 + 10000), true);
  assert.equal(eConfermaAttiva(attesa, t0 + 30001), false);
  assert.equal(eConfermaAttiva(null, t0), false);
});

test("testoRichiestaConferma formatta bene la domanda vocale", () => {
  assert.equal(testoRichiestaConferma("Ho capito 2 cose."), "Ho capito 2 cose. Procedo? Dimmi sì o no.");
  assert.equal(testoRichiestaConferma(""), "Procedo? Dimmi sì o no.");
});
