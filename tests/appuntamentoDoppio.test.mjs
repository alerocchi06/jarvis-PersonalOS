import { test } from "node:test";
import assert from "node:assert/strict";
import { trovaDoppio } from "../lib/appuntamentoDoppio.js";

const lista = [{ id: "a", title: "Volo Roma–Turin — Roma", start: "2026-12-07T08:15:00.000Z" }, { id: "b", title: "Dentista", start: "2026-12-08T09:00:00.000Z" }];

test("un appuntamento con lo stesso titolo e la stessa ora è un doppio", () => {
  assert.equal(trovaDoppio(lista, "Volo Roma–Turin — Roma", "2026-12-07T08:15:00.000Z").id, "a");
  assert.equal(trovaDoppio(lista, "  volo roma–turin —  roma ", "2026-12-07T09:15:00+01:00").id, "a");
});

test("titolo o ora diversi non sono doppi", () => {
  assert.equal(trovaDoppio(lista, "Volo Roma–Turin — Turin", "2026-12-07T08:15:00.000Z"), null);
  assert.equal(trovaDoppio(lista, "Dentista", "2026-12-08T10:00:00.000Z"), null);
  assert.equal(trovaDoppio([], "Dentista", "2026-12-08T09:00:00.000Z"), null);
  assert.equal(trovaDoppio(lista, "", "2026-12-08T09:00:00.000Z"), null);
  assert.equal(trovaDoppio(lista, "Dentista", "non una data"), null);
});
