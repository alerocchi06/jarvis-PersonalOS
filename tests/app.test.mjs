import { test } from "node:test";
import assert from "node:assert/strict";
import { profiloDi, haFunzione, FUNZIONI, APP } from "../lib/app.js";

test("senza scelta si è Jarvis, con tutte le funzioni", () => {
  assert.equal(APP.id, "jarvis");
  assert.equal(profiloDi(undefined).nome, "Jarvis");
  assert.equal(profiloDi("boh").id, "jarvis");
  for (const f of FUNZIONI.filter((x) => !["entrate", "libero", "miniTask", "mercatiHome"].includes(x))) assert.ok(haFunzione(f, profiloDi("jarvis")));
  assert.ok(!haFunzione("entrate", profiloDi("jarvis")) && !haFunzione("libero", profiloDi("jarvis")));   // nate per Profilo3
});

test("Profilo2 e Profilo3 hanno il loro nome e non hanno le funzioni solo-Jarvis", () => {
  assert.equal(profiloDi("profilo2").nome, "Profilo2");
  assert.equal(profiloDi("profilo3").nome, "Profilo3");
  assert.ok(!haFunzione("google", profiloDi("profilo2")) && !haFunzione("biglietti", profiloDi("profilo2")) && !haFunzione("restoo", profiloDi("profilo2")));
  assert.ok(haFunzione("entrate", profiloDi("profilo3")) && haFunzione("libero", profiloDi("profilo3")));
});

test("ogni funzione nominata nel codice con haFunzione(\"…\") esiste nel profilo (un errore di battitura la spegnerebbe per tutti)", async () => {
  const { readFileSync, readdirSync, statSync } = await import("node:fs");
  const radice = new URL("../", import.meta.url);
  const trovate = new Set();
  const visita = (dir) => {
    for (const f of readdirSync(new URL(dir, radice))) {
      if (["node_modules", ".next", ".git"].includes(f)) continue;
      const p = dir + f;
      if (statSync(new URL(p, radice)).isDirectory()) visita(p + "/");
      else if (/\.js$/.test(f)) for (const m of readFileSync(new URL(p, radice), "utf8").matchAll(/haFunzione\("(\w+)"/g)) trovate.add(m[1]);
    }
  };
  for (const d of ["app/", "components/", "lib/"]) visita(d);
  assert.ok(trovate.size >= 8, "pochi usi trovati: il controllo non vede il codice?");
  for (const f of trovate) assert.ok(FUNZIONI.includes(f), `haFunzione("${f}") non è in FUNZIONI`);
});
