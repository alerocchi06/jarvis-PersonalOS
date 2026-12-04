import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePeerUrl } from "../lib/safeUrl.js";

// L'indirizzo di un altro Jarvis finisce in una fetch lato server: un
// indirizzo interno farebbe partire richieste dalla rete di casa o dai
// metadati del cloud.

test("un https pubblico viene ridotto alla sua origine", () => {
  assert.equal(normalizePeerUrl("https://profilo2.vercel.app/qualsiasi/percorso?x=1"), "https://profilo2.vercel.app");
  assert.equal(normalizePeerUrl("  https://profilo2.vercel.app  "), "https://profilo2.vercel.app");
});

test("http semplice è rifiutato", () => {
  assert.equal(normalizePeerUrl("http://profilo2.vercel.app"), null);
});

test("localhost e nomi interni sono rifiutati", () => {
  for (const u of ["https://localhost", "https://app.localhost", "https://stampante.local", "https://db.internal", "https://intranet"]) {
    assert.equal(normalizePeerUrl(u), null, u);
  }
});

test("gli IP privati e di loopback sono rifiutati", () => {
  for (const u of ["https://127.0.0.1", "https://10.0.0.5", "https://192.168.1.2", "https://172.16.0.1", "https://172.31.255.255", "https://169.254.169.254", "https://100.64.0.1", "https://0.0.0.0"]) {
    assert.equal(normalizePeerUrl(u), null, u);
  }
});

test("un IP pubblico e il limite 172.32 passano", () => {
  assert.equal(normalizePeerUrl("https://8.8.8.8"), "https://8.8.8.8");
  assert.equal(normalizePeerUrl("https://172.32.0.1"), "https://172.32.0.1");
});

test("credenziali nell'URL e IPv6 letterale sono rifiutati", () => {
  assert.equal(normalizePeerUrl("https://utente:password@profilo2.vercel.app"), null);
  assert.equal(normalizePeerUrl("https://[::1]"), null);
});

test("input non valido o troppo lungo è rifiutato", () => {
  assert.equal(normalizePeerUrl("non un url"), null);
  assert.equal(normalizePeerUrl(""), null);
  assert.equal(normalizePeerUrl(undefined), null);
  assert.equal(normalizePeerUrl(42), null);
  assert.equal(normalizePeerUrl(`https://${"a".repeat(300)}.com`), null);
});
