import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchPageText } from "../lib/safeFetch.js";
import { cleanText } from "../lib/cleanText.js";
import { validateMacCommand, execFor } from "../lib/macCommands.js";
import { routeQuestion } from "../lib/agents.js";

const resp = (status, body = "", headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: new Map(Object.entries(headers)), text: async () => body, body: null });

test("fetchPageText rifiuta indirizzi interni, http e strani senza nemmeno chiamare la rete", async () => {
  let calls = 0;
  const f = async () => { calls++; return resp(200, "x"); };
  for (const u of ["http://example.com/a", "https://localhost/a", "https://169.254.169.254/latest", "https://10.0.0.5/x", "https://192.168.1.1/", "ftp://example.com", "non un url"]) {
    assert.equal(await fetchPageText(u, { fetchImpl: f }), null, u);
  }
  assert.equal(calls, 0);
});

test("fetchPageText segue al massimo 3 reindirizzamenti e li ricontrolla uno per uno", async () => {
  const hops = [];
  const f = async (u) => { hops.push(u); return hops.length < 3 ? resp(302, "", { location: "/next" + hops.length }) : resp(200, "pagina finale"); };
  assert.equal(await fetchPageText("https://example.com/a", { fetchImpl: f }), "pagina finale");
  const loop = async () => resp(302, "", { location: "/ancora" });
  assert.equal(await fetchPageText("https://example.com/a", { fetchImpl: loop }), null);
  const toInternal = async (u) => (u.includes("example.com") ? resp(302, "", { location: "https://169.254.169.254/meta" }) : resp(200, "segreto"));
  assert.equal(await fetchPageText("https://example.com/a", { fetchImpl: toInternal }), null);
});

test("fetchPageText non legge più del tetto e non scoppia su errori", async () => {
  const big = "a".repeat(5000);
  assert.equal((await fetchPageText("https://example.com/", { fetchImpl: async () => resp(200, big), maxBytes: 100 })).length, 100);
  assert.equal(await fetchPageText("https://example.com/", { fetchImpl: async () => resp(404) }), null);
  assert.equal(await fetchPageText("https://example.com/", { fetchImpl: async () => { throw new Error("rete"); } }), null);
});

test("cleanText toglie il markdown ma lascia C# e #1", () => {
  assert.equal(cleanText("campo *next* e **forte**"), "campo next e forte");
  assert.equal(cleanText("# Titolo\n* uno\n* due"), "Titolo\n• uno\n• due");
  assert.equal(cleanText("scrivo in C# e sono il #1"), "scrivo in C# e sono il #1");
  assert.equal(cleanText(null), "");
});

test("una notifica che comincia con - non può diventare un'opzione di osascript", () => {
  assert.equal(validateMacCommand({ comando: "notifica", argomento: "-lJavaScript" }), null);
  assert.equal(validateMacCommand({ comando: "notifica", argomento: "-eXYZ" }), null);
  const n = execFor({ comando: "notifica", argomento: "Ciao - amico" });
  const i = n.args.indexOf("--");
  assert.ok(i > 0 && i === n.args.length - 2, "manca il -- prima del testo");
  assert.equal(n.args.at(-1), "Ciao - amico");
});

test("'cosa devo a Marco' va a Finanze, 'cosa devo fare' resta all'agenda", () => {
  assert.equal(routeQuestion("Cosa devo a Marco?"), "finanze");
  assert.equal(routeQuestion("Quanto mi deve Anna?"), "finanze");
  assert.equal(routeQuestion("Cosa devo fare domani?"), "pianificatore");
});
