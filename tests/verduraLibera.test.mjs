import { test } from "node:test";
import assert from "node:assert/strict";
import { eVerduraLibera } from "../lib/shoppingCategories.js";

test("la verdura libera (senza quantità) non va in lista della spesa", () => {
  for (const nome of ["verdure", "verdura", "Verdura libera", "verdure a scelta libera", "insalata a volontà", "ortaggi misti", "contorno di stagione"]) {
    assert.ok(eVerduraLibera({ name: nome, amount: null }), `${nome} (letta dal modello)`);
    assert.ok(eVerduraLibera({ name: nome, quantity: null }), `${nome} (voce già salvata)`);
  }
});

test("la verdura con una quantità resta, e gli altri prodotti non si toccano", () => {
  assert.ok(!eVerduraLibera({ name: "zucchine", amount: 200 }));
  assert.ok(!eVerduraLibera({ name: "verdure", amount: 300 }), "con una quantità scritta nella dieta resta");
  assert.ok(!eVerduraLibera({ name: "verdure", quantity: "300 g" }));
  assert.ok(!eVerduraLibera({ name: "pane integrale", amount: null }));
  assert.ok(!eVerduraLibera({ name: "marmellata", amount: null }));
  assert.ok(!eVerduraLibera({ name: "insalata di riso", amount: null }), "un piatto non è verdura libera");
  assert.ok(!eVerduraLibera(null));
});
