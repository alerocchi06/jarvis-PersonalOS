import { test } from "node:test";
import assert from "node:assert/strict";
import { scegliDaTogliere } from "../lib/pulisciVercel.js";

test("scegliDaTogliere tiene gli ultimi N deploy production READY e quelli in corso, e segnala il resto", () => {
  const deps = [
    { uid: "p1", target: "production", readyState: "READY", createdAt: 100 },
    { uid: "p2", target: "production", readyState: "READY", createdAt: 200 },
    { uid: "p3", target: "production", readyState: "READY", createdAt: 300 },
    { uid: "p4", target: "production", readyState: "READY", createdAt: 400 },
    { uid: "p5", target: "production", readyState: "READY", createdAt: 500 },
    { uid: "err1", target: "production", readyState: "ERROR", createdAt: 450 },
    { uid: "prev1", target: null, readyState: "READY", createdAt: 460 },
    { uid: "bld1", target: "production", readyState: "BUILDING", createdAt: 600 },
  ];
  const { tieni, togli } = scegliDaTogliere(deps, { quanti: 3 });
  assert.deepEqual(tieni.map((d) => d.uid).sort(), ["bld1", "p3", "p4", "p5"]);
  assert.deepEqual(togli.map((d) => d.uid).sort(), ["err1", "p1", "p2", "prev1"]);
});

test("scegliDaTogliere non elimina mai niente se ci sono meno deploy del minimo da tenere", () => {
  const deps = [
    { uid: "p1", target: "production", readyState: "READY", createdAt: 100 },
    { uid: "p2", target: "production", readyState: "READY", createdAt: 200 },
  ];
  const { tieni, togli } = scegliDaTogliere(deps, { quanti: 3 });
  assert.equal(tieni.length, 2);
  assert.equal(togli.length, 0);
});
