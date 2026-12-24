// Mark XVIII (H01–H05): segnalibri offline, merge/conflitto, idempotenza e telecomando QR.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  creaSegnalibroLezione,
  riconciliaSegnalibri,
  creaRegistroIdempotente,
  creaSessioneTelecomandoQR,
} from "../lib/continuitaDispositivi.js";

test("H01/H02: modifiche offline compatibili si uniscono; conflitto sullo stesso campo offre entrambe le versioni", () => {
  const base = creaSegnalibroLezione({ actionId: "a0", documentoId: "fisica-1", paginaPdf: 3, nota: "Inizio", versioneBase: 1, dispositivo: "mac" });
  const mac = { ...base, paginaPdf: 4, dispositivo: "mac" };
  const iphone = { ...base, nota: "Rivedere dimostrazione", dispositivo: "iphone" };

  const unito = riconciliaSegnalibri(base, mac, iphone);
  assert.equal(unito.stato, "unito");
  assert.equal(unito.segnalibro.paginaPdf, 4);
  assert.equal(unito.segnalibro.nota, "Rivedere dimostrazione");

  const iphoneConflitto = { ...base, paginaPdf: 7, dispositivo: "iphone" };
  const conflitto = riconciliaSegnalibri(base, mac, iphoneConflitto);
  assert.equal(conflitto.stato, "conflitto");
  assert.deepEqual(conflitto.campiInConflitto, ["paginaPdf"]);
  assert.equal(conflitto.puoConservareEntrambe, true);
  assert.equal(conflitto.versioneLocale.paginaPdf, 4);
  assert.equal(conflitto.versioneRemota.paginaPdf, 7);
});

test("H03: consegna ripetuta dello stesso actionId non crea un secondo inserimento", () => {
  const reg = creaRegistroIdempotente();
  let scritture = 0;
  const r1 = reg.esegui("act-99", () => { scritture += 1; return { id: "ev-1" }; });
  const r2 = reg.esegui("act-99", () => { scritture += 1; return { id: "ev-2" }; });
  assert.equal(r1.duplicato, false);
  assert.equal(r2.duplicato, true);
  assert.equal(r2.esito.id, "ev-1");
  assert.equal(scritture, 1);
});

test("H04: telecomando QR accetta solo pagina/segnalibro, rispetta scadenza e revoca immediata", () => {
  const t0 = 1_700_000_000_000;
  const s = creaSessioneTelecomandoQR({ codice: "QR-77", ttlMs: 60_000, now: t0 });
  assert.equal(s.autorizza({ codiceInviato: "QR-77", azione: "segnalibro", now: t0 + 1000 }).ok, true);
  assert.equal(s.autorizza({ codiceInviato: "QR-77", azione: "elimina_tutto", now: t0 + 1000 }).motivo, "azione_non_consentita");
  assert.equal(s.autorizza({ codiceInviato: "QR-77", azione: "pagina", now: t0 + 61_000 }).motivo, "codice_scaduto");
  s.revoca();
  assert.equal(s.autorizza({ codiceInviato: "QR-77", azione: "pagina", now: t0 + 2000 }).motivo, "sessione_revocata");
});
