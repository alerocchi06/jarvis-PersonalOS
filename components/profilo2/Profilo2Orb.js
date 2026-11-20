"use client";

import { useEffect, useRef } from "react";
// Import mirati invece di "import * as THREE" — solo così il bundler può
// scartare (tree-shaking) il resto della libreria mai usato qui.
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  WebGLRenderTarget,
  HalfFloatType,
  Group,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  SphereGeometry,
  RingGeometry,
  Vector2,
  Points,
  PointsMaterial,
  Sprite,
  SpriteMaterial,
  CanvasTexture,
  AdditiveBlending,
  DoubleSide,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { CAPTURE_EVENT, ACTIVITY_EVENT } from "@/lib/useAutoRefresh";

// Il centro visivo della Home — l'interfaccia di Profilo2 (ridisegno,
// settembre 2026): un nucleo di energia azzurra dentro strati
// olografici concentrici che girano ognuno per conto suo, a velocità e
// versi diversi. Tutti gli strati sono pieni (archi e tacche fatti di
// triangoli, non linee da 1px): devono leggersi anche quando l'orb è
// piccolo, 116px su telefono.
//
// Reagisce a quello che fa Profilo2 — stati da CaptureBar via
// "jarvis:orb-state" (idle | listening | processing | done | error), più
// "speaking" da lib/speech.js (non da CaptureBar: la lettura ad alta voce
// dura ben oltre la cattura che l'ha generata):
// - a riposo: rotazioni lente, il nucleo respira;
// - mentre ascolta: l'interfaccia si "sveglia" (si allarga, si accende)
//   e la corona di barre attorno al nucleo si muove con la tua voce —
//   ogni parola riconosciuta ("jarvis:orb-voice") la fa salire;
// - mentre elabora: gli anelli accelerano, le luci corrono sugli archi;
// - mentre PARLA (dopo una risposta, sempre — vedi speakSmart): si
//   ingrandisce molto più che negli altri stati, in primo piano, e la
//   corona di barre pulsa da sola (non serve energia vera della voce,
//   solo l'idea di parlare) finché la lettura non finisce;
// - a cattura salvata (e al clic): un'onda parte dal nucleo e si allarga.
// Un clic porta alla barra di cattura ("jarvis:focus-capture"). Si ferma
// da solo quando la Home non si vede.

export const ORB_STATE_EVENT = "jarvis:orb-state";
export const ORB_VOICE_EVENT = "jarvis:orb-voice";
// Da lib/speech.js, mai da CaptureBar — vedi la nota su mode qui sotto.
export const ORB_SPEAKING_EVENT = "jarvis:orb-speaking";

const TWO_PI = Math.PI * 2;
// azzurro a riposo (lo stesso accento dell'anello), quasi bianco dove passa la luce
const BASE_RGB = [0.22, 0.74, 0.97];
const HOT_RGB = [0.85, 0.97, 1.0];

// ---- Costruttore di strati: archi pieni e tacche sul piano XY (davanti
// alla camera), a una profondità z. Ogni vertice ricorda il suo angolo e
// un peso (quanto è acceso di suo), così updateLayer fa scorrere una luce
// lungo lo strato cambiando solo i colori, mai la geometria.
function makeLayer(z = 0) {
  const positions = [];
  const angles = [];
  const weights = [];
  const api = {
    quad(r0, r1, a0, a1, w) {
      const p = (r, a) => [Math.cos(a) * r, Math.sin(a) * r, z];
      const v = [p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a0), p(r1, a1), p(r0, a1)];
      const va = [a0, a0, a1, a0, a1, a1];
      v.forEach((xyz, i) => {
        positions.push(...xyz);
        angles.push(va[i]);
        weights.push(w);
      });
    },
    arc(r0, r1, from, to, w, step = 0.04) {
      const n = Math.max(1, Math.ceil((to - from) / step));
      for (let i = 0; i < n; i++) api.quad(r0, r1, from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n, w);
    },
    // archi in sequenza da un motivo [lunghezza, vuoto]: pezzi di misure
    // diverse ma fisse — sembrano progettati, non un tratteggio uniforme
    pattern(r0, r1, parts, w, offset = 0) {
      const total = parts.reduce((sum, [len, gap]) => sum + len + gap, 0);
      const k = TWO_PI / total;
      let a = 0;
      for (const [len, gap] of parts) {
        api.arc(r0, r1, offset + a * k, offset + (a + len) * k, w);
        a += len + gap;
      }
    },
    // scala graduata: tacche radiali, le maggiori più lunghe e più accese
    ticks(rOut, len, count, majorEvery, width, w) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TWO_PI;
        const major = i % majorEvery === 0;
        const half = width / 2;
        api.quad(rOut - (major ? len * 2 : len), rOut, a - half, a + half, major ? w * 1.5 : w);
      }
    },
    build() {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
      geometry.setAttribute("aAngle", new Float32BufferAttribute(angles, 1));
      geometry.setAttribute("aWeight", new Float32BufferAttribute(weights, 1));
      // il colore si calcola sulla scheda grafica (vedi LAYER_VERTEX): la CPU
      // cambia solo quattro numeri a fotogramma, non migliaia di vertici
      const material = new ShaderMaterial({
        uniforms: { uHead: { value: 0 }, uBase: { value: 0.3 }, uGain: { value: 1 }, uTail: { value: 1.3 } },
        vertexShader: LAYER_VERTEX,
        fragmentShader: LAYER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      const group = new Group();
      group.add(mesh);
      return { group, mesh, material };
    },
  };
  return api;
}

// Colore di ogni vertice: peso × (livello di fondo + una luce in testa a
// "head" con la coda che sfuma dietro di sé), dall'azzurro al bianco.
const LAYER_VERTEX = `
  attribute float aAngle;
  attribute float aWeight;
  uniform float uHead;
  uniform float uBase;
  uniform float uGain;
  uniform float uTail;
  varying vec3 vColor;
  void main() {
    float d = mod(uHead - aAngle, 6.28318530718);
    float trail = d < uTail ? pow(1.0 - d / uTail, 2.0) : 0.0;
    float f = min(1.6, aWeight * (uBase + trail * uGain));
    float h = min(1.0, trail * uGain * 0.8);
    vColor = mix(vec3(${BASE_RGB.join(",")}), vec3(${HOT_RGB.join(",")}), h) * f;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const LAYER_FRAGMENT = `
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

function updateLayer(layer, head, base, gain, tail = 1.3) {
  const u = layer.material.uniforms;
  u.uHead.value = head;
  u.uBase.value = base;
  u.uGain.value = gain;
  u.uTail.value = tail;
}

// Macchia di luce morbida (bianco al centro, sfuma a zero).
function makeGlowTexture(inner, mid) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, mid);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}

function setupScene(container) {
  const width = container.clientWidth;
  const height = container.clientHeight;

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, width / height, 0.1, 100);
  camera.position.set(0, 0, 6);
  camera.lookAt(0, 0, 0);

  const isMobile = window.innerWidth < 900;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 1);
  container.appendChild(renderer.domElement);

  // Passaggio intermedio con anti-scalettatura (MSAA): senza, i bordi degli
  // archi escono sfocati anche se il renderer ha antialias acceso.
  const pr = renderer.getPixelRatio();
  const target = new WebGLRenderTarget(Math.max(1, Math.floor(width * pr)), Math.max(1, Math.floor(height * pr)), { samples: 4, type: HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // bloom calcolato a risoluzione limitata: è già sfocato di suo
  const bloomRes = isMobile ? 320 : 480;
  const bloomPass = new UnrealBloomPass(new Vector2(Math.min(width, bloomRes), Math.min(height, bloomRes)), 0.6, 0.4, 0.3);
  composer.addPass(bloomPass);

  // Tutta l'interfaccia in un gruppo che oscilla appena in 3D: gli strati
  // stanno a profondità diverse, così l'oscillazione li fa scorrere uno
  // sull'altro (parallasse) — un ologramma, non un disegno piatto.
  const hud = new Group();
  scene.add(hud);

  const layers = {};
  let L;

  // corona di barre della voce (vedi writeBars): 64 barre sottili attorno
  // al nucleo, la lunghezza la decide la voce
  const BAR_COUNT = 64;
  const barGeo = new BufferGeometry();
  const barPosAttr = new Float32BufferAttribute(new Float32Array(BAR_COUNT * 6 * 3), 3);
  barGeo.setAttribute("position", barPosAttr);
  const bars = new Mesh(barGeo, new MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }));
  bars.frustumCulled = false;
  bars.position.z = 0.2;
  hud.add(bars);

  // anello interno pieno, stretto attorno al nucleo
  L = makeLayer(0.25);
  L.arc(0.6, 0.625, 0, TWO_PI, 0.9);
  L.ticks(0.66, 0.02, 90, 5, 0.012, 0.5);
  layers.inner = L.build();

  // segmenti larghi: il pezzo "meccanico" più vicino al nucleo
  L = makeLayer(0.15);
  L.pattern(0.72, 0.8, [[10, 1.2], [4, 1.2], [10, 1.2], [4, 1.2], [10, 1.2], [4, 1.2]], 0.75);
  layers.gear = L.build();

  // scala graduata
  L = makeLayer(0.05);
  L.ticks(1.0, 0.045, 96, 8, 0.014, 0.6);
  L.arc(1.02, 1.03, 0, TWO_PI, 0.35);
  layers.scale = L.build();

  // l'anello principale: archi pesanti con i varchi
  L = makeLayer(0);
  L.pattern(1.12, 1.24, [[34, 4], [18, 4], [30, 4], [8, 4]], 1.0, 0.3);
  L.arc(1.28, 1.292, 0, TWO_PI, 0.4);
  layers.main = L.build();

  // tratteggio fine
  L = makeLayer(-0.08);
  L.pattern(1.42, 1.47, Array.from({ length: 40 }, () => [1, 1.4]), 0.55);
  layers.dash = L.build();

  // scala esterna, sottile, a quattro quadranti
  L = makeLayer(-0.16);
  L.ticks(1.74, 0.04, 144, 12, 0.009, 0.5);
  for (let q = 0; q < 4; q++) L.arc(1.76, 1.772, q * (TWO_PI / 4) + 0.12, (q + 1) * (TWO_PI / 4) - 0.12, 0.45);
  layers.outer = L.build();

  // quattro staffe spesse in diagonale: la cornice
  L = makeLayer(-0.24);
  for (let q = 0; q < 4; q++) {
    const c = q * (TWO_PI / 4) + Math.PI / 4;
    L.arc(1.9, 1.98, c - 0.13, c + 0.13, 0.85);
    L.arc(1.9, 1.93, c + 0.18, c + 0.24, 0.6);
    L.arc(1.9, 1.93, c - 0.24, c - 0.18, 0.6);
  }
  layers.brackets = L.build();

  // due anelli sottili che girano in 3D attorno al nucleo, su assi
  // diversi: danno profondità vera in mezzo agli strati piatti
  L = makeLayer(0);
  L.pattern(0.9, 0.915, [[20, 2], [6, 2], [20, 2], [6, 2]], 0.5);
  layers.gyroA = L.build();
  L = makeLayer(0);
  L.pattern(0.94, 0.952, [[12, 3], [12, 3], [12, 3]], 0.4);
  layers.gyroB = L.build();

  Object.values(layers).forEach((layer) => hud.add(layer.group));

  // il nucleo: sfera bianca, bagliore stretto, alone largo
  const glowTexture = makeGlowTexture("rgba(224,247,255,1)", "rgba(56,189,248,0.4)");
  const haloTexture = makeGlowTexture("rgba(125,211,252,0.9)", "rgba(2,132,199,0.22)");
  const nucleus = new Mesh(new SphereGeometry(0.17, 32, 32), new MeshBasicMaterial({ color: 0xe0f2ff }));
  const coreGlow = new Sprite(new SpriteMaterial({ map: glowTexture, color: 0xbae6fd, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  coreGlow.scale.setScalar(1.05);
  const coreHalo = new Sprite(new SpriteMaterial({ map: haloTexture, transparent: true, opacity: 0.3, depthWrite: false, blending: AdditiveBlending }));
  coreHalo.scale.setScalar(3.2);
  hud.add(coreHalo, coreGlow, nucleus);

  // il plasma: punti su una sfera attorno al nucleo, spostati da onde che
  // scorrono — energia che si agita, non una palla liscia
  const PLASMA = isMobile ? 360 : 700;
  const plasmaDir = new Float32Array(PLASMA * 3);
  for (let i = 0; i < PLASMA; i++) {
    const th = Math.random() * TWO_PI;
    const ph = Math.acos(2 * Math.random() - 1);
    plasmaDir.set([Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph)], i * 3);
  }
  const plasmaPos = new Float32BufferAttribute(new Float32Array(PLASMA * 3), 3);
  const plasmaGeo = new BufferGeometry();
  plasmaGeo.setAttribute("position", plasmaPos);
  const plasma = new Points(plasmaGeo, new PointsMaterial({ size: 0.05, map: glowTexture, color: 0x7dd3fc, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  plasma.frustumCulled = false;
  hud.add(plasma);

  // l'onda: un anello che nasce dal nucleo e si allarga svanendo
  const shock = new Mesh(new RingGeometry(0.97, 1.0, 128), new MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }));
  hud.add(shock);

  // pulviscolo: pochi granelli che salgono piano nel volume — la luce
  // di un proiettore, dà profondità all'ologramma
  const DUST = isMobile ? 70 : 140;
  const dustBase = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    const r = 0.5 + Math.random() * 1.7;
    const a = Math.random() * TWO_PI;
    dustBase.set([Math.cos(a) * r, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 1.6], i * 3);
  }
  const dustPos = new Float32BufferAttribute(new Float32Array(dustBase), 3);
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute("position", dustPos);
  const dust = new Points(dustGeo, new PointsMaterial({ size: 0.045, map: glowTexture, color: 0x38bdf8, transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending }));
  dust.frustumCulled = false;
  scene.add(dust);

  function handleResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    // composer.setSize riporta il bloom a piena risoluzione: rimetti il tetto
    bloomPass.setSize(Math.min(w, bloomRes), Math.min(h, bloomRes));
  }

  const disposables = [
    ...Object.values(layers).flatMap((l) => [l.mesh.geometry, l.mesh.material]),
    barGeo, bars.material, nucleus.geometry, nucleus.material, coreGlow.material, coreHalo.material,
    plasmaGeo, plasma.material, shock.geometry, shock.material, dustGeo, dust.material,
    glowTexture, haloTexture,
  ];

  return {
    renderer, composer, bloomPass, hud, layers, barPosAttr, BAR_COUNT, nucleus, coreGlow, coreHalo,
    plasmaDir, plasmaPos, PLASMA, shock, dustBase, dustPos, DUST, handleResize, disposables, isMobile,
  };
}

export default function Profilo2Orb() {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const s = setupScene(container);
    const { renderer, composer, bloomPass, hud, layers, barPosAttr, BAR_COUNT, nucleus, coreGlow, coreHalo, plasmaDir, plasmaPos, PLASMA, shock, dustBase, dustPos, DUST, handleResize } = s;
    const baseBloomStrength = bloomPass.strength;

    // "idle" | "listening" | "processing" — "speaking" NON passa più di
    // qui (vedi speakingActive sotto): il ciclo done→idle di CaptureBar
    // scatta a tempo fisso (2200ms) mentre una lettura vera dura quanto
    // dura, spesso di più — condividere lo stesso canale faceva tornare
    // piccolo l'orb a metà frase, scoperto ascoltando davvero.
    let mode = "idle";
    let awake = 0; // 0..1: quanto l'interfaccia è "sveglia" (ascolto, lavoro o lettura)
    let busy = 0; // 0..1: quanto sta elaborando
    let speakingActive = false; // vero per tutta la lettura vera, un canale suo
    let speaking = 0; // 0..1: quanto è "in scena" mentre Profilo2 parla, segue speakingActive
    let voice = 0; // energia della voce: sale a ogni parola riconosciuta (o sintetica, mentre parla), poi cala
    let clock = 0; // tempo interno degli strati: corre più svelto quando lavora

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frameId = null;
    let lastFrameTime = 0;
    let lastT = 0;

    // Guizzo (clic, cattura): una guardia contro l'eco — ACTIVITY_EVENT e
    // CAPTURE_EVENT arrivano per la STESSA azione a frazioni di secondo.
    let lastFlareAt = -Infinity;
    function handleFlare() {
      const now = performance.now();
      if (now - lastFlareAt < 900) return;
      lastFlareAt = now;
    }
    window.addEventListener(CAPTURE_EVENT, handleFlare);
    window.addEventListener(ACTIVITY_EVENT, handleFlare);

    function handleOrbState(event) {
      const st = event.detail;
      mode = st === "listening" || st === "processing" ? st : "idle";
      if (st === "done") handleFlare();
    }
    window.addEventListener(ORB_STATE_EVENT, handleOrbState);

    function handleVoice() {
      voice = Math.min(1.4, voice + 0.55);
    }
    window.addEventListener(ORB_VOICE_EVENT, handleVoice);

    // Canale suo, indipendente da mode/ORB_STATE_EVENT — vedi la nota sopra.
    function handleSpeaking(event) {
      speakingActive = Boolean(event.detail);
    }
    window.addEventListener(ORB_SPEAKING_EVENT, handleSpeaking);

    function handleClick() {
      handleFlare();
      window.dispatchEvent(new Event("jarvis:focus-capture"));
    }
    container.addEventListener("click", handleClick);
    container.style.cursor = "pointer";

    // Barre della voce: a riposo solo puntini; mentre ascolta si allungano
    // con l'energia della voce, con un profilo che scorre attorno al cerchio.
    function writeBars(t) {
      const arr = barPosAttr.array;
      const r0 = 0.44;
      const half = (TWO_PI / BAR_COUNT) * 0.28;
      for (let i = 0; i < BAR_COUNT; i++) {
        const a = (i / BAR_COUNT) * TWO_PI + Math.PI / 2;
        const shape = 0.55 + 0.45 * Math.sin(a * 3 + t * 5.2) * Math.sin(a * 5 - t * 3.1 + 1.3);
        const len = 0.012 + awake * 0.02 + voice * 0.11 * Math.max(0.15, shape) + busy * 0.03 * (0.5 + 0.5 * Math.sin(a * 8 - t * 9));
        const r1 = r0 + len;
        const p = (r, ang) => [Math.cos(ang) * r, Math.sin(ang) * r, 0];
        const v = [p(r0, a - half), p(r1, a - half), p(r1, a + half), p(r0, a - half), p(r1, a + half), p(r0, a + half)];
        v.forEach((xyz, k) => arr.set(xyz, (i * 6 + k) * 3));
      }
      barPosAttr.needsUpdate = true;
    }

    // 30fps (20 su telefono): movimento lento, il bloom costa
    const FRAME_INTERVAL = 1000 / (s.isMobile ? 20 : 30);

    function animate(now = performance.now()) {
      frameId = requestAnimationFrame(animate);
      if (now - lastFrameTime < FRAME_INTERVAL) return;
      lastFrameTime = now;
      const t = (now - start) / 1000;
      const dt = Math.min(0.1, t - lastT);
      lastT = t;

      if (!reduceMotion) {
        const ease = Math.min(1, dt * 3);
        awake += (((mode !== "idle" || speakingActive) ? 1 : 0) - awake) * ease;
        busy += ((mode === "processing" ? 1 : 0) - busy) * ease;
        speaking += ((speakingActive ? 1 : 0) - speaking) * ease;
        // Mentre parla non c'è una voce vera da misurare (è sintesi, non
        // microfono) — si finge un ritmo che sale e scende da solo, così le
        // barre si muovono come se stesse davvero parlando.
        if (speakingActive) voice = 0.5 + 0.5 * Math.abs(Math.sin(t * 7.3)) * Math.abs(Math.sin(t * 2.9 + 0.7));
        else voice *= Math.exp(-dt / 0.45);

        const sinceFlare = (now - lastFlareAt) / 1000;
        const flare = sinceFlare >= 0 ? Math.exp(-sinceFlare / 0.6) : 0;

        clock += dt * (1 + busy * 3 + awake * 0.6 + flare * 3);

        // l'oscillazione 3D di tutto l'ologramma (parallasse tra strati)
        hud.rotation.x = 0.22 * Math.sin(t * 0.23) + 0.05 * Math.sin(t * 0.61);
        hud.rotation.y = 0.28 * Math.sin(t * 0.17 + 1.2);
        // da sveglio si allarga appena, come quando qualcuno alza lo sguardo;
        // mentre parla molto di più — deve sembrare in primo piano, non solo attento
        hud.scale.setScalar(1 + awake * 0.06 + flare * 0.04 + speaking * 0.4);

        // ogni strato col suo verso e la sua velocità
        layers.inner.group.rotation.z = clock * 0.35;
        layers.gear.group.rotation.z = -clock * 0.22;
        layers.scale.group.rotation.z = clock * 0.06;
        layers.main.group.rotation.z = clock * 0.12;
        layers.dash.group.rotation.z = -clock * 0.08;
        layers.outer.group.rotation.z = clock * 0.025;
        layers.brackets.group.rotation.z = -clock * 0.03 + 0.1 * Math.sin(t * 0.3);
        layers.gyroA.group.rotation.set(clock * 0.5, 0.6, 0);
        layers.gyroB.group.rotation.set(-0.7, clock * 0.42, 0.3);

        // luci che corrono sugli strati — lente a riposo, fitte al lavoro
        const lit = 0.32 + awake * 0.1 + busy * 0.06 + flare * 0.35;
        updateLayer(layers.inner, clock * 2.2, lit, 1.0);
        updateLayer(layers.gear, -clock * 1.4, lit, 1.1, 2.0);
        updateLayer(layers.scale, clock * 0.9 + 2, lit * 0.9, 1.3);
        updateLayer(layers.main, clock * (0.8 + busy * 1.4) + 1, lit * 0.85, 1.0, 1.8);
        updateLayer(layers.dash, -clock * 1.1, lit * 0.9, 1.0);
        updateLayer(layers.outer, clock * 0.5 + 4, lit * 0.8, 1.0, 2.2);
        updateLayer(layers.brackets, clock * 0.4, lit, 0.6);
        updateLayer(layers.gyroA, clock * 1.5, lit * 0.8, 0.9);
        updateLayer(layers.gyroB, -clock * 1.2, lit * 0.8, 0.9);

        writeBars(t);

        // il plasma: onde che scorrono sulla sfera; più agitato al lavoro
        const pa = plasmaPos.array;
        const agit = 0.06 + awake * 0.04 + busy * 0.06 + voice * 0.08 + flare * 0.1;
        for (let i = 0; i < PLASMA; i++) {
          const x = plasmaDir[i * 3];
          const y = plasmaDir[i * 3 + 1];
          const z = plasmaDir[i * 3 + 2];
          const n = Math.sin(x * 4 + t * 1.7) * Math.sin(y * 5 - t * 1.3) + Math.sin(z * 6 + t * 2.1) * 0.6;
          const r = 0.3 + agit * n;
          pa[i * 3] = x * r;
          pa[i * 3 + 1] = y * r;
          pa[i * 3 + 2] = z * r;
        }
        plasmaPos.needsUpdate = true;

        // nucleo: respira; si accende quando ascolta, pulsa quando elabora
        const breathe = 1 + 0.07 * Math.sin(t * 0.9) + busy * 0.1 * Math.sin(t * 7);
        nucleus.scale.setScalar(breathe + flare * 0.5 + voice * 0.15);
        coreGlow.scale.setScalar(0.85 * (breathe + awake * 0.1 + flare * 0.4 + voice * 0.15));
        coreHalo.scale.setScalar(3.2 * (1 + 0.06 * Math.sin(t * 0.45)) * (1 + flare * 0.2 + awake * 0.1));
        coreHalo.material.opacity = 0.22 + awake * 0.05 + flare * 0.12 + speaking * 0.1;
        bloomPass.strength = baseBloomStrength * (1 + flare * 0.6 + awake * 0.08 + busy * 0.08 + speaking * 0.25);

        // l'onda: da 0.4 a ~2.3 mentre il guizzo si spegne
        shock.scale.setScalar(0.4 + (1 - flare) * 1.9);
        shock.material.opacity = flare > 0.02 ? flare * 0.9 : 0;

        // pulviscolo che sale piano e ricomincia dal basso
        const da = dustPos.array;
        for (let i = 0; i < DUST; i++) {
          const y = dustBase[i * 3 + 1] + t * (0.08 + (i % 5) * 0.02);
          da[i * 3 + 1] = ((((y + 2) % 4) + 4) % 4) - 2;
        }
        dustPos.needsUpdate = true;
      } else if (!s.staticDrawn) {
        // movimento ridotto: un'immagine ferma
        Object.values(layers).forEach((layer, k) => updateLayer(layer, k * 1.3, 0.4, 0.8));
        layers.gyroA.group.rotation.set(1.1, 0.6, 0);
        layers.gyroB.group.rotation.set(-0.7, 0.9, 0.3);
        writeBars(0);
        const pa = plasmaPos.array;
        for (let i = 0; i < PLASMA * 3; i++) pa[i] = plasmaDir[i] * 0.3;
        plasmaPos.needsUpdate = true;
        s.staticDrawn = true;
      }
      composer.render();
    }

    // Anima solo se nel viewport E la scheda è in primo piano.
    let inView = false;
    function tryStart() {
      if (!document.hidden && inView && frameId === null) {
        lastT = (performance.now() - start) / 1000;
        animate();
      }
    }
    function tryStop() {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView) tryStart();
        else tryStop();
      },
      { threshold: 0.01 }
    );
    observer.observe(container);

    function handleVisibilityChange() {
      if (document.hidden) tryStop();
      else tryStart();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Avvio a freddo (icona dal Dock dopo Cmd+Q): document.hidden può
    // leggere vero per un istante senza che poi arrivi un evento — un
    // secondo tentativo poco dopo.
    const retryId = setTimeout(tryStart, 300);

    window.addEventListener("resize", handleResize);

    // Home nascosta al montaggio → canvas 0x0 e nessun "resize" al ritorno:
    // il ResizeObserver vede anche quel passaggio.
    let sizeObserver = null;
    if (typeof ResizeObserver === "function") {
      sizeObserver = new ResizeObserver(() => handleResize());
      sizeObserver.observe(container);
    }

    // Contesto WebGL tolto dal browser (scheda in background a lungo):
    // ScreenHome rimonta il componente da zero.
    function handleContextLost(event) {
      event.preventDefault();
      tryStop();
      window.dispatchEvent(new Event("jarvis:orb-context-lost"));
    }
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost, false);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearTimeout(retryId);
      window.removeEventListener("resize", handleResize);
      if (sizeObserver) sizeObserver.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost, false);
      window.removeEventListener(CAPTURE_EVENT, handleFlare);
      window.removeEventListener(ACTIVITY_EVENT, handleFlare);
      window.removeEventListener(ORB_STATE_EVENT, handleOrbState);
      window.removeEventListener(ORB_VOICE_EVENT, handleVoice);
      window.removeEventListener(ORB_SPEAKING_EVENT, handleSpeaking);
      container.removeEventListener("click", handleClick);
      if (frameId !== null) cancelAnimationFrame(frameId);
      s.disposables.forEach((d) => d.dispose());
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="profilo2-orb" aria-hidden="true">
      <div className="profilo2-orb-halo" />
      <div ref={containerRef} className="profilo2-orb-canvas" />
      <div className="profilo2-orb-scan" />
    </div>
  );
}
