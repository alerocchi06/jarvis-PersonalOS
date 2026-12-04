import { test } from "node:test";
import assert from "node:assert/strict";
import { cronAutorizzato } from "../lib/cronAuth.js";

const req = (h) => ({ headers: { get: (k) => (k === "authorization" ? h : null) } });

test("solo il segreto giusto apre; senza segreto configurato non entra nessuno", () => {
  const prima = { ...process.env };
  try {
    delete process.env.CRON_SECRET; delete process.env.RICERCHE_CRON_SECRET;
    assert.equal(cronAutorizzato(req("Bearer undefined")), false, "variabile mancante: 'Bearer undefined' non deve entrare");
    assert.equal(cronAutorizzato(req("Bearer ")), false);
    process.env.CRON_SECRET = "abc123segreto";
    assert.equal(cronAutorizzato(req("Bearer abc123segreto")), true);
    assert.equal(cronAutorizzato(req("Bearer abc123segretO")), false);
    assert.equal(cronAutorizzato(req("abc123segreto")), false, "senza Bearer no");
    assert.equal(cronAutorizzato(req(null)), false);
    process.env.RICERCHE_CRON_SECRET = "altro-segreto";
    assert.equal(cronAutorizzato(req("Bearer altro-segreto")), false, "di serie vale solo CRON_SECRET");
    assert.equal(cronAutorizzato(req("Bearer altro-segreto"), ["RICERCHE_CRON_SECRET", "CRON_SECRET"]), true);
    assert.equal(cronAutorizzato(req("Bearer abc123segreto"), ["RICERCHE_CRON_SECRET", "CRON_SECRET"]), true);
  } finally { process.env = prima; }
});
