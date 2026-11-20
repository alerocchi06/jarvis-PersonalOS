// La "casa di Jarvis" vista dall'alto, in pixel art: una stanza per agente, e ogni
// agente è un personaggino che ci vive. Al lavoro va alla scrivania; a riposo
// passeggia per casa, va a trovare gli altri nelle loro stanze (passando dalle
// porte e dai corridoi), si siede, consegna il lavoro finito alla sala di controllo
// e di notte torna a dormire. Qui sta la piccola macchina a stati che li muove, tutta
// provabile senza disegnare: la planimetria è in lib/casaLayout.js, i percorsi in
// lib/casaNav.js, il disegno in lib/casaDraw.js, la tela in components/CasaPixel.js.
export * from "./casaLayout.js";
import { ROOMS, PLACES, ALL_ROOMS, MEET_SEATS, roomKey, roomAt, spot } from "./casaLayout.js";
import { findPath, snapPx } from "./casaNav.js";

export const SPEED_WALK = 16;   // px/s: una passeggiata
export const SPEED_RUN = 24;    // px/s: quando corre al lavoro
export const DONE_MS = 1400;    // quanto dura la "festa" a lavoro finito

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const sp = (id, rel) => snapPx(spot(id, rel).x, spot(id, rel).y);

export function makeChar(id, rng = Math.random) {
  const p = sp(id, pick(ROOMS[id].idle, rng));
  return { id, x: p.x, y: p.y, facing: 1, dir: "down", state: "idle", path: [], pathKey: null, plan: [], planStarted: false, timer: 0.5 + rng() * 2, waitLeft: 0, doneLeft: 0, emote: null };
}

// Cammina lungo il percorso a `speed` px/s. Vero quando è arrivato.
function follow(ch, speed, dt) {
  let left = speed * dt;
  while (left > 0 && ch.path.length) {
    const n = ch.path[0];
    const d = dist(ch, n);
    // da che parte guarda: in orizzontale di lato, in verticale di fronte (giù) o di spalle (su)
    if (d > 0.01) ch.dir = Math.abs(n.x - ch.x) > Math.abs(n.y - ch.y) ? (n.x > ch.x ? "right" : "left") : (n.y > ch.y ? "down" : "up");
    if (d <= left + 0.001) { ch.x = n.x; ch.y = n.y; ch.path.shift(); left -= d; }
    else { ch.x += ((n.x - ch.x) / d) * left; ch.y += ((n.y - ch.y) / d) * left; left = 0; if (Math.abs(n.x - ch.x) > 0.3) ch.facing = n.x > ch.x ? 1 : -1; }
    if (d > 0.01 && Math.abs(n.x - ch.x) > 0.01) ch.facing = n.x > ch.x ? 1 : -1;
  }
  ch.state = ch.path.length ? "walk" : ch.state === "walk" ? "idle" : ch.state;
  return ch.path.length === 0;
}

function homeIdle(ch, rng) { return sp(ch.id, pick(ROOMS[ch.id].idle, rng)); }

// Chi sta ora in quella stanza (oltre a `ch`)?
function someoneIn(key, ch, chars) {
  return Object.values(chars).some((o) => o !== ch && roomAt(o.x, o.y) === key);
}

function allKeys() { return [...new Set(Object.keys(ALL_ROOMS).map(roomKey))]; }

// La casa segue l'ora anche a tavola: a colazione, a pranzo e a cena (ora decimale nel fuso dell'utente) chi non lavora
// passa spesso dalla cucina. Solo una preferenza: nessuno smette di lavorare per andarci.
export function oraDiCucina(hour) {
  const h = Number(hour);
  return (h >= 7 && h < 9) || (h >= 12 && h < 14) || (h >= 19.5 && h < 21.5);
}

// Un passo della macchina a stati. `mode`: "work" (sta lavorando per te), "done" (ha
// appena finito) o undefined (a riposo). `env`: { rng, night (0..1), chars (tutti i
// personaggi, per i saluti) }. Cambia `ch` sul posto.
export function stepChar(ch, dt, mode, env = {}) {
  const rng = env.rng || Math.random;
  const night = env.night || 0;
  const chars = env.chars || {};
  const home = ROOMS[ch.id];
  const homeKey = roomKey(ch.id);

  // --- riunione di squadra: corre al tavolo dell'ufficio, al posto che gli tocca, e chiacchiera
  if (mode === "meet") {
    ch.plan = []; ch.planStarted = false; ch.doneLeft = 0; ch.timer = 0;
    const seat = MEET_SEATS[(env.seat || 0) % MEET_SEATS.length];
    const w = sp("pianificatore", seat.at);
    if (ch.pathKey !== "meet" && dist(ch, w) > 0.5) { ch.path = findPath(ch.x, ch.y, w.x, w.y); ch.pathKey = "meet"; ch.emote = null; }
    if (ch.path.length) { follow(ch, SPEED_RUN, dt); return ch; }
    ch.x = w.x; ch.y = w.y; ch.state = "meet"; ch.pathKey = "meet"; ch.dir = seat.face; ch.emote = "chat";
    return ch;
  }
  if (ch.state === "meet") { ch.state = "idle"; ch.pathKey = null; ch.emote = null; ch.timer = 1 + rng() * 2; ch.dir = "down"; }

  // --- al lavoro: corre alla scrivania, qualunque cosa stesse facendo
  if (mode === "work") {
    ch.plan = []; ch.planStarted = false; ch.emote = null; ch.doneLeft = 0; ch.timer = 0;
    const w = sp(ch.id, home.work);
    if (ch.pathKey !== "work" && dist(ch, w) > 0.5) { ch.path = findPath(ch.x, ch.y, w.x, w.y); ch.pathKey = "work"; }
    if (ch.path.length) { follow(ch, SPEED_RUN, dt); return ch; }
    ch.x = w.x; ch.y = w.y; ch.state = "work"; ch.pathKey = "work"; ch.dir = "up";   // alla scrivania sta di spalle, rivolto al tavolo
    return ch;
  }
  if (ch.state === "work") { ch.state = "idle"; ch.pathKey = null; ch.timer = 1 + rng() * 2; ch.dir = "down"; }

  // --- lavoro finito: un attimo di festa, poi porta il risultato alla sala di controllo e torna a casa
  if (mode === "done" && ch.state !== "done" && ch.doneLeft <= 0) { ch.state = "done"; ch.dir = "down"; ch.doneLeft = DONE_MS / 1000; ch.path = []; ch.plan = []; ch.planStarted = false; }
  if (ch.state === "done") {
    ch.doneLeft -= dt;
    if (ch.doneLeft <= 0) {
      ch.state = "idle";
      ch.plan = home.hall ? [] : [{ goto: sp("generale", [24, 40]) }, { wait: 1.4, emote: "done" }, { goto: homeIdle(ch, rng) }];
      ch.planStarted = false; ch.timer = 0.5;
    }
    return ch;
  }

  // --- un piano in corso (andare in un posto, aspettare un po')
  if (ch.plan.length) {
    const st = ch.plan[0];
    if (st.goto) {
      if (!ch.planStarted) { ch.path = findPath(ch.x, ch.y, st.goto.x, st.goto.y); ch.planStarted = true; ch.pathKey = null; }
      if (ch.path.length) follow(ch, SPEED_WALK, dt);
      if (!ch.path.length) { ch.plan.shift(); ch.planStarted = false; ch.state = "idle"; }
    } else {
      if (!ch.planStarted) { ch.planStarted = true; ch.waitLeft = st.wait; ch.emote = st.emote || null; ch.state = "idle"; }
      ch.waitLeft -= dt;
      if (ch.waitLeft <= 0) { ch.plan.shift(); ch.planStarted = false; ch.emote = null; ch.timer = 1.5 + rng() * 3; }
    }
    return ch;
  }

  // --- notte: ognuno a casa sua, a dormire
  if (night > 0.6) {
    if (roomAt(ch.x, ch.y) !== homeKey) ch.plan = [{ goto: homeIdle(ch, rng) }];
    else ch.state = "idle";
    return ch;
  }

  // --- giorno, niente da fare: se qualcuno è venuto a trovarlo, si gira verso di lui e chiacchierano
  const buddy = Object.values(chars).find((o) => o !== ch && o.state !== "walk" && dist(o, ch) < 18 && roomAt(o.x, o.y) === roomAt(ch.x, ch.y) && roomAt(ch.x, ch.y) !== null);
  if (buddy && night <= 0.6) { ch.dir = Math.abs(buddy.x - ch.x) >= Math.abs(buddy.y - ch.y) ? (buddy.x > ch.x ? "right" : "left") : (buddy.y > ch.y ? "down" : "up"); ch.emote = "chat"; }
  else if (ch.emote === "chat" && !ch.plan.length) ch.emote = null;
  // --- giorno, niente da fare: aspetta un po', poi decide cosa fare
  ch.state = "idle";
  ch.timer -= dt;
  if (ch.timer > 0) return ch;
  const r = rng();
  // all'ora dei pasti si cammina meno per la propria stanza e più verso la cucina
  const aTavola = env.cucina && homeKey !== "cucina";
  if (aTavola && r < 0.7) {
    const there = sp("cucina", pick(ALL_ROOMS.cucina.idle, rng));
    ch.plan = [{ goto: there }, { wait: 5 + rng() * 5, emote: PLACES.cucina.emote }, { goto: homeIdle(ch, rng) }];
  } else if (r < 0.45) {
    // una passeggiata nella propria stanza
    ch.plan = [{ goto: homeIdle(ch, rng) }];
    ch.timer = 1 + rng() * 3;
  } else if (r < 0.83) {
    // va a trovare qualcuno in un'altra stanza, si ferma un po' e torna
    const others = allKeys().filter((k) => k !== homeKey);
    const key = homeKey !== "cucina" && rng() < 0.3 ? "cucina" : pick(others, rng);   // il caffè è la meta preferita
    const place = PLACES[key];  // cucina e giardino: nessuno ci abita, ognuno ha il suo gesto
    const resident = place ? key : pick(Object.keys(ROOMS).filter((i) => roomKey(i) === key), rng);
    const there = sp(resident, pick(ALL_ROOMS[resident].idle, rng));
    const emote = place ? place.emote : key === "persone" ? "coffee" : someoneIn(key, ch, chars) ? "chat" : "look";
    ch.plan = [{ goto: there }, { wait: 4 + rng() * 4, emote }, { goto: homeIdle(ch, rng) }];
  } else {
    // si siede un momento alla propria scrivania
    ch.plan = [{ goto: sp(ch.id, home.work) }, { wait: 3 + rng() * 3 }, { goto: homeIdle(ch, rng) }];
  }
  ch.planStarted = false;
  return ch;
}

// ---- il gatto ---------------------------------------------------------------------------------
// Vive nella casa come gli altri ma non lavora: di notte dorme sul cuscino del Salotto; di giorno segue
// qualcuno per un po', gira per le stanze o si siede a pulirsi.
export const SPEED_PET = 22;
const SLEEP_SPOT = [42, 41];   // sul cuscino rosa del Salotto

export function makePet(rng = Math.random) {
  const p = sp("persone", SLEEP_SPOT);
  return { x: p.x, y: p.y, facing: 1, dir: "down", state: "sleep", path: [], timer: 2 + rng() * 3, follow: null, followLeft: 0, repath: 0 };
}

export function stepPet(pet, dt, env = {}) {
  const rng = env.rng || Math.random;
  const night = env.night || 0;
  const chars = env.chars || {};
  const walking = pet.path.length > 0;
  if (walking) { follow(pet, SPEED_PET, dt); if (!pet.path.length) { pet.state = "sit"; pet.timer = 2 + rng() * 3; } else { pet.state = "walk"; } }
  // notte: va a dormire sul suo posto
  if (night > 0.6) {
    pet.follow = null;
    const home = sp("persone", SLEEP_SPOT);
    if (pet.path.length) return pet;
    if (dist(pet, home) > 2) { pet.path = findPath(pet.x, pet.y, home.x, home.y); pet.state = "walk"; return pet; }
    pet.state = "sleep";
    return pet;
  }
  if (pet.state === "sleep") { pet.state = "sit"; pet.timer = 1 + rng() * 2; }
  // sta seguendo qualcuno: ogni tanto ricalcola la strada, e si ferma quando gli è vicino
  if (pet.follow) {
    const target = chars[pet.follow];
    pet.followLeft -= dt; pet.repath -= dt;
    if (!target || pet.followLeft <= 0) { pet.follow = null; pet.path = []; pet.state = "sit"; pet.timer = 2; return pet; }
    if (dist(pet, target) < 8) { pet.path = []; pet.state = "sit"; return pet; }
    if (pet.repath <= 0) { pet.path = findPath(pet.x, pet.y, target.x + (target.facing > 0 ? -5 : 5), target.y); pet.repath = 1.4; pet.state = pet.path.length ? "walk" : "sit"; }
    return pet;
  }
  if (pet.path.length) return pet;
  pet.timer -= dt;
  if (pet.timer > 0) return pet;
  const r = rng();
  const ids = Object.keys(chars);
  if (r < 0.5 && ids.length) { pet.follow = pick(ids, rng); pet.followLeft = 7 + rng() * 6; pet.repath = 0; }
  else if (r < 0.8) { const key = pick(allKeys(), rng); const id = PLACES[key] ? key : pick(Object.keys(ROOMS).filter((i) => roomKey(i) === key), rng); const p = sp(id, pick(ALL_ROOMS[id].idle, rng)); pet.path = findPath(pet.x, pet.y, p.x, p.y); pet.state = "walk"; }
  else { pet.state = "sit"; pet.timer = 3 + rng() * 3; }
  return pet;
}
