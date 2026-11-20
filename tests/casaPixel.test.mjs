import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOMS, PLACES, ROOM, W, H, roomRect, roomKey, roomAt, spot, makeChar, stepChar, makePet, stepPet, MEET_SEATS, SPEED_RUN } from "../lib/casaPixel.js";
import { grid, cellOf, centerOf, walkable, walkablePx, findPath, snapPx, GW, GH, CELL } from "../lib/casaNav.js";
import { AGENT_LIST } from "../lib/agents.js";

// Un generatore "a caso" ma sempre uguale, per test ripetibili.
function seeded(seed = 1) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const allSpots = () => Object.entries({ ...ROOMS, ...PLACES }).flatMap(([id, r]) => [...(r.work ? [r.work] : []), ...r.idle].map((rel) => ({ id, rel, p: spot(id, rel) })));

test("ogni agente ha una stanza, e ogni stanza sta dentro la tela", () => {
  for (const a of AGENT_LIST) assert.ok(ROOMS[a.id], `manca la stanza di ${a.id}`);
  for (const id of Object.keys(ROOMS)) {
    const r = roomRect(id);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, id);
  }
});

test("le stanze non si sovrappongono (tranne chi le condivide)", () => {
  const ids = Object.keys(ROOMS).filter((i) => !ROOMS[i].hall && !ROOMS[i].shared);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = roomRect(ids[i]), b = roomRect(ids[j]);
    assert.equal(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, false, `${ids[i]} / ${ids[j]}`);
  }
  assert.deepEqual(roomRect("generale"), roomRect("operativo"));
  assert.deepEqual(roomRect("posta"), roomRect("pianificatore"));
});

test("la griglia ha la misura giusta e le stanze e i corridoi sono liberi", () => {
  assert.equal(GW, Math.ceil(W / CELL));
  assert.equal(grid().length, GH);
  assert.equal(walkablePx(52.5, 120), true);  // corridoio verticale (sotto l'ufficio)
  assert.equal(walkablePx(154.5, 80), true);  // il corridoio fra le stanze e la cucina
  assert.equal(walkablePx(80, 103.5), true);  // corridoio orizzontale
  assert.equal(walkablePx(1, 1), false);      // il margine
  assert.equal(walkablePx(3, 3), false);      // l'angolo di un muro
});

test("ogni punto dove si sta o si lavora è su una casella libera e dentro la propria stanza", () => {
  for (const { id, rel, p } of allSpots()) {
    assert.ok(walkablePx(p.x, p.y), `${id}: (${rel}) cade su un mobile o un muro`);
    assert.equal(roomAt(p.x, p.y), roomKey(id), `${id}: (${rel}) esce dalla stanza`);
  }
});

test("da ogni punto si arriva a ogni altro, e il percorso non attraversa muri né mobili", () => {
  const pts = allSpots().map((s) => snapPx(s.p.x, s.p.y));
  for (let a = 0; a < pts.length; a += 3) for (let b = 0; b < pts.length; b += 4) {
    const path = findPath(pts[a].x, pts[a].y, pts[b].x, pts[b].y);
    const same = Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y) < 1;
    if (same) { assert.equal(path.length, 0); continue; }
    assert.ok(path.length > 0, `nessuna strada da ${a} a ${b}`);
    let prev = cellOf(pts[a].x, pts[a].y);
    for (const q of path) {
      const c = cellOf(q.x, q.y);
      assert.ok(walkable(...c), `il percorso passa su una casella bloccata ${c}`);
      assert.ok(Math.abs(c[0] - prev[0]) <= 1 && Math.abs(c[1] - prev[1]) <= 1, "salto fra caselle");
      if (c[0] !== prev[0] && c[1] !== prev[1]) assert.ok(walkable(c[0], prev[1]) && walkable(prev[0], c[1]), "angolo tagliato");
      prev = c;
    }
    const last = path.at(-1);
    assert.ok(Math.hypot(last.x - pts[b].x, last.y - pts[b].y) <= 3, "non arriva a destinazione");
  }
});

test("per andare da una stanza all'altra si passa dai corridoi", () => {
  const a = snapPx(spot("pianificatore", ROOMS.pianificatore.work).x, spot("pianificatore", ROOMS.pianificatore.work).y);
  const b = snapPx(spot("finanze", ROOMS.finanze.work).x, spot("finanze", ROOMS.finanze.work).y);
  const path = findPath(a.x, a.y, b.x, b.y);
  assert.ok(path.some((p) => roomAt(p.x, p.y) === null), "non passa da nessun corridoio");
  assert.ok(path.some((p) => roomAt(p.x, p.y) === null && Math.abs(p.x - 52.5) < 2), "non usa il corridoio fra le prime due colonne");
});

test("a riposo di giorno vive la casa, resta sempre su caselle libere e torna a casa", () => {
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id, seeded(11))]));
  const away = new Set();
  const rng = seeded(5);
  for (let i = 0; i < 9000; i++) {
    for (const ch of Object.values(chars)) {
      stepChar(ch, 1 / 15, undefined, { rng, night: 0, chars });
      assert.ok(ch.x >= 0 && ch.y >= 0 && ch.x < W && ch.y < H, `${ch.id} fuori dalla tela`);
      assert.ok(walkablePx(ch.x, ch.y), `${ch.id} è su un muro o un mobile (${ch.x.toFixed(1)}, ${ch.y.toFixed(1)})`);
      if (roomAt(ch.x, ch.y) !== roomKey(ch.id)) away.add(ch.id);
    }
  }
  assert.ok(away.size >= 8, `pochi personaggi hanno mai lasciato la propria stanza (${away.size})`);
});

test("di notte tornano a casa e ci restano", () => {
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id, seeded(3))]));
  const rng = seeded(9);
  // prima di giorno, per farli uscire
  for (let i = 0; i < 3000; i++) for (const ch of Object.values(chars)) stepChar(ch, 1 / 15, undefined, { rng, night: 0, chars });
  for (let i = 0; i < 3000; i++) for (const ch of Object.values(chars)) stepChar(ch, 1 / 15, undefined, { rng, night: 1, chars });
  for (const ch of Object.values(chars)) assert.equal(roomAt(ch.x, ch.y), roomKey(ch.id), `${ch.id} non è tornato a dormire`);
  const before = Object.values(chars).map((c) => [c.x, c.y]);
  for (let i = 0; i < 600; i++) for (const ch of Object.values(chars)) stepChar(ch, 1 / 15, undefined, { rng, night: 1, chars });
  Object.values(chars).forEach((c, i) => assert.deepEqual([c.x, c.y], before[i], `${c.id} si muove di notte`));
});

test("quando deve lavorare lascia quello che sta facendo e corre alla scrivania", () => {
  for (const id of Object.keys(ROOMS)) {
    const ch = makeChar(id, seeded(2));
    const rng = seeded(8);
    // lo mando a spasso fuori casa
    for (let i = 0; i < 6000 && roomAt(ch.x, ch.y) === roomKey(id); i++) stepChar(ch, 1 / 15, undefined, { rng, night: 0 });
    let steps = 0;
    while (ch.state !== "work" && steps++ < 3000) stepChar(ch, 1 / 15, "work", { rng });
    assert.equal(ch.state, "work", `${id} non è arrivato`);
    assert.equal(roomAt(ch.x, ch.y), roomKey(id));
    assert.ok(steps < 3000);
  }
  assert.ok(SPEED_RUN > 0);
});

test("a lavoro finito fa la festa, porta il risultato alla sala di controllo e torna a casa", () => {
  const ch = makeChar("finanze", seeded(5));
  const rng = seeded(7);
  for (let i = 0; i < 1500; i++) stepChar(ch, 1 / 15, "work", { rng });
  stepChar(ch, 1 / 15, "done", { rng });
  assert.equal(ch.state, "done");
  let visitedHall = false, sawDoneEmote = false;
  for (let i = 0; i < 1500; i++) {
    stepChar(ch, 1 / 15, undefined, { rng, night: 0 });
    if (roomAt(ch.x, ch.y) === "hall") visitedHall = true;
    if (ch.emote === "done") sawDoneEmote = true;
  }
  assert.ok(visitedHall, "non è passato dalla sala di controllo");
  assert.ok(sawDoneEmote, "niente segno di lavoro consegnato");
});

test("se arriva di nuovo del lavoro durante la festa, torna subito a lavorare", () => {
  const ch = makeChar("sport", seeded(5));
  for (let i = 0; i < 1500; i++) stepChar(ch, 1 / 15, "work");
  stepChar(ch, 1 / 15, "done");
  for (let i = 0; i < 600; i++) stepChar(ch, 1 / 15, "work");
  assert.equal(ch.state, "work");
});

test("chi vive nella sala di controllo non fa la consegna (è già lì)", () => {
  const ch = makeChar("generale", seeded(5));
  for (let i = 0; i < 900; i++) stepChar(ch, 1 / 15, "work");
  stepChar(ch, 1 / 15, "done");
  for (let i = 0; i < 40; i++) stepChar(ch, 1 / 15, undefined, { rng: seeded(1) });
  assert.equal(ch.plan.some((s) => s.goto && s.goto.y > 100), false);
});

test("il gatto di notte dorme sul cuscino del Salotto, di giorno gira e resta su caselle libere", () => {
  const rng = seeded(5);
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id, seeded(9))]));
  const pet = makePet(rng);
  assert.equal(pet.state, "sleep");
  assert.equal(roomAt(pet.x, pet.y), "persone");
  const seen = new Set();
  for (let i = 0; i < 6000; i++) {
    for (const ch of Object.values(chars)) stepChar(ch, 1 / 15, undefined, { rng, night: 0, chars });
    stepPet(pet, 1 / 15, { rng, night: 0, chars });
    assert.ok(walkablePx(pet.x, pet.y), `il gatto è su un mobile o un muro (${pet.x}, ${pet.y})`);
    seen.add(pet.state);
  }
  assert.ok(seen.has("walk") && seen.has("sit"), `stati visti: ${[...seen]}`);
  for (let i = 0; i < 6000 && !(pet.state === "sleep"); i++) stepPet(pet, 1 / 15, { rng, night: 1, chars });
  assert.equal(pet.state, "sleep");
  assert.equal(roomAt(pet.x, pet.y), "persone");
});

test("i posti della riunione sono nell'ufficio, liberi e raggiungibili; la squadra ci corre e poi torna a casa", () => {
  for (const seat of MEET_SEATS) {
    const p = spot("pianificatore", seat.at);
    assert.ok(walkablePx(p.x, p.y), `posto ${seat.at} su un mobile`);
    assert.equal(roomAt(p.x, p.y), "pianificatore");
  }
  const ids = ["salute", "universita", "interessi", "ricerca", "sport"];
  const chars = Object.fromEntries(ids.map((id) => [id, makeChar(id, seeded(2))]));
  for (let i = 0; i < 1500; i++) ids.forEach((id, k) => stepChar(chars[id], 1 / 15, "meet", { rng: seeded(1), night: 0, seat: k }));
  ids.forEach((id, k) => {
    const want = snapPx(spot("pianificatore", MEET_SEATS[k].at).x, spot("pianificatore", MEET_SEATS[k].at).y);
    assert.equal(chars[id].state, "meet", id);
    assert.ok(Math.hypot(chars[id].x - want.x, chars[id].y - want.y) < 1, `${id} non è al suo posto`);
  });
  for (let i = 0; i < 400; i++) ids.forEach((id) => stepChar(chars[id], 1 / 15, "done", { rng: seeded(1), night: 0, chars }));
  for (const id of ids) assert.notEqual(chars[id].state, "meet", id);
});
