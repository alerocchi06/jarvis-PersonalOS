"use client";

import { useEffect, useMemo, useRef } from "react";
import { W, H, ROOMS, PLACES, roomRect, roomKey, makeChar, stepChar, makePet, stepPet, oraDiCucina } from "@/lib/casaPixel";
import { drawStatic, drawFrame, weatherKind, nightAmount, umoreGatto, stagioneDi } from "@/lib/casaDraw";
import { AGENT_LIST } from "@/lib/agents";
import { APP } from "@/lib/app";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { drawVita } from "@/lib/casaVita";

// La casa di Jarvis vista dall'alto, in pixel art: una stanza per agente e un
// personaggino che ci lavora. Quando un agente è al lavoro il suo personaggio
// va alla scrivania, la stanza si accende e un fumetto dice cosa sta leggendo;
// a lavoro finito fa un saltino. Disegno: lib/casaDraw.js; movimento e stanze:
// lib/casaPixel.js.
// Veloce e nitida (10 nov 2026): il disegno si fa sempre su una tela piccola (207×156) e poi si ingrandisce a numero INTERO di
// pixel per ogni pixel della casa, alla risoluzione vera dello schermo (niente sfocature né pixel di misure diverse); 30 fotogrammi al
// secondo, il primo disegnato subito, e fermo del tutto quando la casa non si vede (scorsa via o altra schermata).
//
// agentState: { [idAgente]: "work" | "done" }; bubbles: { [idAgente]: "testo" }.
// azioniLuoghi: { cucina: { label, onClick } } — rende toccabili le stanze senza agente (cucina e giardino).
// 30 fotogrammi al secondo al computer, 15 sul telefono (dic 2026, misurato: a pagina ferma la Home lavorava il triplo delle
// altre schermate). La pixel art non perde niente e i personaggi vanno alla stessa velocità: il passo dipende dal tempo, non dai fotogrammi.
const FRAME_MS = 33;
const FRAME_MS_TELEFONO = 66;

// vita (dic 2026, lib/casaVita.js): scatoloni, libri, bandiera, ospiti e l'oggetto raro del giorno, ricavati dai dati della Home.
export default function CasaPixel({ agentState = {}, bubbles = {}, selected = null, onPick = null, arredo = [], edit = false, onEdit = null, paused = false, badges = {}, azioniLuoghi = {}, vita = null, canvasRefEsterno = null, macBots = [], macStatus = null, selectedMacBot = null, onPickMacBot = null }) {
  const canvasRefInterno = useRef(null);
  const canvasRef = canvasRefEsterno || canvasRefInterno;   // chi vuole la foto della casa (idea 151) passa il suo
  const vitaRef = useRef(vita);
  vitaRef.current = vita;
  const bgRef = useRef(null);
  const arredoRef = useRef(arredo);
  arredoRef.current = arredo;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const stateRef = useRef(agentState);
  stateRef.current = agentState;
  const risveglia = useRef(null);
  const statoScena = JSON.stringify([paused, agentState, arredo, vita]);
  const firedRef = useRef({});
  const prevRef = useRef({});

  // "done" è un attimo solo: si fa partire alla transizione, non a ogni fotogramma.
  useEffect(() => {
    for (const a of AGENT_LIST) {
      const now = agentState[a.id];
      if (now === "done" && prevRef.current[a.id] !== "done") firedRef.current[a.id] = true;
      prevRef.current[a.id] = now;
    }
  }, [agentState]);

  useEffect(() => {
    const view = canvasRef.current;
    if (!view) return undefined;
    const mac = APP.id === "jarvis" && Boolean(window.webkit?.messageHandlers?.voceV2 || window.webkit?.messageHandlers?.jarvisMac);
    const vctx = view.getContext("2d");
    // dove si disegna davvero: la tela piccola; `view` la mostra ingrandita
    const buf = document.createElement("canvas");
    buf.width = W; buf.height = H;
    const ctx = buf.getContext("2d");
    const bg = document.createElement("canvas");
    bg.width = W; bg.height = H;
    drawStatic(bg.getContext("2d"), arredoRef.current);
    bgRef.current = bg;
    const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id)]));
    // chi è in riunione si siede al primo posto libero e ci resta finché dura
    const seats = {};
    const seatOf = (id) => { if (!(id in seats)) { const used = new Set(Object.values(seats)); let k = 0; while (used.has(k)) k++; seats[id] = k; } return seats[id]; };
    const pet = makePet();
    // l'umore del gatto segue le abitudini di oggi (una lettura condivisa con la Home, nessuna AI); senza dati resta neutro
    let habits = null;
    cachedFetch("/api/today-summary", { ttlMs: 60000 }).then((d) => { if (d) habits = { done: d.habitsDone, total: d.habitsTotal }; }).catch(() => {});
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // il meteo vero: lo legge dalla copia che la barra in alto ha già salvato (nessuna richiesta in più)
    let kind = "clear";
    const readKind = () => { try { kind = weatherKind(JSON.parse(localStorage.getItem("jarvis:weather"))?.data?.label); } catch { kind = "clear"; } };
    readKind();
    const cambiaMeteo = () => { readKind(); risveglia.current?.(); };
    window.addEventListener("jarvis:meteo", cambiaMeteo);
    const kindTimer = setInterval(readKind, 60000);

    // ingrandimento a numero intero: quanti pixel dello schermo per ogni pixel della casa
    let k = 0;
    const misura = () => {
      const nk = Math.min(mac ? 2 : 8, Math.max(1, Math.round(((view.clientWidth || W) * (window.devicePixelRatio || 1)) / W)));
      if (nk !== k) { k = nk; view.width = W * k; view.height = H * k; }
    };
    const mostra = () => { vctx.imageSmoothingEnabled = false; vctx.drawImage(buf, 0, 0, W * k, H * k); };
    misura();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { misura(); mostra(); }) : null;
    ro?.observe(view);

    let visibile = true;
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => { visibile = e.isIntersecting; if (visibile) risveglia.current?.(); }, { rootMargin: "80px" }) : null;
    io?.observe(view);

    const oraDecimale = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
    const stagione = stagioneDi(new Date(`${getTodayKey()}T12:00:00`));   // foglie, petali o albero di Natale: la data è quella dell'app (lib/date.js), non dell'orologio del telefono
    // il primo fotogramma subito, senza aspettare il primo giro: la casa non resta nera
    drawFrame(ctx, bg, chars, {}, 0, oraDecimale(), kind, pet, stagione);
    drawVita(ctx, vitaRef.current, 0);
    mostra();

    const passoMs = window.matchMedia?.("(pointer: coarse)").matches ? FRAME_MS_TELEFONO : FRAME_MS;
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const t0 = last;

    function frame(now) {
      if (!mac) raf = requestAnimationFrame(frame);
      else {
        const lavora = Object.values(stateRef.current).some(s => s === "work" || s === "meet");
        const attiva = !document.hidden && visibile && !pausedRef.current && (document.hasFocus() || lavora);
        if (!attiva) return;
        // Movimento tranquillo a riposo, più fluido durante le interazioni.
        const intervallo = lavora || now < fino ? 90 : 240;
        timer = setTimeout(ridisegna, reduce ? 60000 : intervallo);
      }
      if (document.hidden || pausedRef.current || !visibile) { last = now; return; }   // non si vede: niente disegno
      const dt = Math.min(mac ? 0.26 : 0.1, (now - last) / 1000);
      last = now;
      acc = mac ? dt * 1000 : acc + dt * 1000;
      if (!mac && acc < passoMs - 2) return;
      const step = acc / 1000;
      acc = 0;
      const st = stateRef.current;
      const hour = oraDecimale();
      const cucina = oraDiCucina(hour);
      const working = {};
      for (const id of Object.keys(ROOMS)) {
        const s = st[id];
        working[id] = s === "work";
        let mode;
        if (s !== "meet" && id in seats) delete seats[id];
        if (s === "meet") mode = "meet";
        else if (s === "work") mode = "work";
        else if (firedRef.current[id]) { mode = "done"; firedRef.current[id] = false; }
        stepChar(chars[id], reduce ? 0 : step, mode, { seat: mode === "meet" ? seatOf(id) : 0, night: nightAmount(hour), chars, cucina });
      }
      pet.umore = habits ? umoreGatto(habits, hour) : null;
      stepPet(pet, reduce ? 0 : step, { chars, night: nightAmount(hour) });
      drawFrame(ctx, bg, chars, working, (now - t0) / 1000, hour, kind, pet, stagione);
      drawVita(ctx, vitaRef.current, (now - t0) / 1000);
      mostra();
    }
    // Sul Mac un solo timer, senza richiedere fotogrammi tra due aggiornamenti.
    let timer, fino = 0;
    function ridisegna() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      raf = requestAnimationFrame(frame);
    }
    function riprendi() {
      fino = performance.now() + 1800;
      ridisegna();
    }
    if (mac) {
      risveglia.current = riprendi;
      window.addEventListener("focus", riprendi);
      document.addEventListener("visibilitychange", ridisegna);
      view.addEventListener("pointerdown", riprendi);
      view.addEventListener("pointerenter", riprendi);
      riprendi();
    } else raf = requestAnimationFrame(frame);
    return () => {
      risveglia.current = null;
      window.removeEventListener("focus", riprendi);
      document.removeEventListener("visibilitychange", ridisegna);
      view.removeEventListener("pointerdown", riprendi);
      view.removeEventListener("pointerenter", riprendi);
      clearTimeout(timer);
      window.removeEventListener("jarvis:meteo", cambiaMeteo);
      cancelAnimationFrame(raf); clearInterval(kindTimer); ro?.disconnect(); io?.disconnect();
    };
  }, []);

  useEffect(() => { risveglia.current?.(); }, [statoScena]);

  // L'arredo è cambiato (messo o tolto un oggetto): si ridisegna lo sfondo fermo.
  useEffect(() => {
    const bg = bgRef.current;
    if (!bg) return;
    const g = bg.getContext("2d");
    g.clearRect(0, 0, W, H);
    drawStatic(g, arredo);
  }, [arredo]);

  // In modalità arredo un tocco sulla tela dice dove: da pixel dello schermo a pixel logici.
  function onCanvasClick(e) {
    if (!edit || !onEdit) return;
    const r = e.currentTarget.getBoundingClientRect();
    onEdit(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
  }

  // Etichette e fumetti: testo vero (HTML), non pixel — leggibile e accessibile. Le icone dei residenti e il nome
  // stanno separati: sul telefono (spazio poco) resta l'icona, grande, e il nome si legge toccando.
  const labels = useMemo(() => {
    const seen = new Set();
    const places = Object.entries(PLACES).map(([id, p]) => ({ key: id, icons: "", nome: p.luogo, members: [], r: roomRect(id) }));
    return [...AGENT_LIST.flatMap((a) => {
      const key = roomKey(a.id);
      if (seen.has(key)) return [];
      seen.add(key);
      const r = roomRect(a.id);
      const members = AGENT_LIST.filter((x) => roomKey(x.id) === key).map((x) => x.id);
      const icons = ROOMS[a.id].hall ? "" : members.filter((m) => m !== "operativo" && m !== "generale").map((m) => AGENT_LIST.find((x) => x.id === m).icona).join(" ");
      const nome = ROOMS[a.id].hall ? "Sala di controllo" : ROOMS[a.id].luogo;
      return [{ key, icons, nome, members, r }];
    }), ...places];
  }, []);

  const botsByRoom = useMemo(() => {
    const map = {};
    for (const b of macBots || []) {
      const stanza = b?.stanza && ROOMS[b.stanza] ? b.stanza : "generale";
      const k = roomKey(stanza);
      if (!map[k]) map[k] = [];
      map[k].push(b);
    }
    return map;
  }, [macBots]);

  return (
    <div className={`casa${edit ? " casa-editing" : ""}`} role="img" aria-label={`La casa di ${APP.nome}: una stanza per ogni agente`}>
      <canvas ref={canvasRef} width={W} height={H} className="casa-canvas" aria-hidden="true" onClick={onCanvasClick} />
      {labels.map(({ key, icons, nome, members, r }) => {
        const meeters = AGENT_LIST.filter((a) => agentState[a.id] === "meet");
        const meeting = key === "pianificatore" && meeters.length > 0;   // la squadra si riunisce nell'ufficio
        const on = meeting || members.some((m) => agentState[m] === "work");
        const bubble = meeting ? meeters.slice(0, 3).map((a) => `${a.icona} ${bubbles[a.id] || "ci penso…"}`).join(" · ") : members.map((m) => bubbles[m]).find(Boolean);
        // In una stanza con più agenti (l'ufficio: agenda e posta) ogni tocco passa al
        // successivo, e dopo l'ultimo toglie la scelta.
        const pickable = members.filter((m) => m !== "operativo");
        const at = pickable.indexOf(selected);
        const pickId = at === -1 ? pickable[0] : pickable[at + 1] || null;
        const luogo = azioniLuoghi[key];   // cucina e giardino non hanno un agente: al massimo una scorciatoia
        const agente = Boolean(onPick && members.length);
        const clickable = agente || Boolean(luogo);
        const onClick = agente ? () => onPick(pickId) : luogo ? luogo.onClick : undefined;
        const label = agente ? (pickId ? `Parla con ${AGENT_LIST.find((a) => a.id === pickId)?.nome}` : "Torna alla scelta automatica") : luogo?.label;
        const roomBots = onPickMacBot ? (botsByRoom[key] || []) : [];
        const hasBotSelected = Boolean(selectedMacBot && roomBots.some((b) => b.nome.toLowerCase() === selectedMacBot.toLowerCase()));
        const isSelected = Boolean((selected && members.includes(selected)) || hasBotSelected);
        const roomStyle = { left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / W) * 100}%`, height: `${(r.h / H) * 100}%` };
        if (roomBots.length > 0) {
          return (
            <div key={key} className={`casa-room casa-room-host${on ? " on" : ""}${badges[key] ? " ha-badge" : ""}${isSelected ? " sel" : ""}${clickable ? " pick" : ""}`} style={roomStyle}>
              {clickable && (
                <button type="button" className="casa-room-hit" onClick={onClick} aria-label={label} aria-pressed={agente ? Boolean(selected && members.includes(selected)) : undefined} />
              )}
              <div className="casa-bots" aria-label={`Bot Mac in ${nome}`}>
                {roomBots.map((b) => {
                  const selBot = Boolean(selectedMacBot && selectedMacBot.toLowerCase() === b.nome.toLowerCase());
                  const workBot = Boolean(macStatus?.occupato && macStatus.occupato.toLowerCase() === b.nome.toLowerCase());
                  return (
                    <button
                      key={b.nome}
                      type="button"
                      className={`casa-bot-pill${selBot ? " on" : ""}${workBot ? " work" : ""}`}
                      aria-pressed={selBot}
                      title={`${b.nome} · ${b.ruolo || "Bot sul Mac"}`}
                      onClick={(e) => { e.stopPropagation(); onPickMacBot(b.nome); }}
                    >
                      <i className={`casa-bot-dot ${workBot ? "work" : macStatus?.macAcceso ? "on" : "off"}`} aria-hidden="true" />
                      <span>{b.icona || "🤖"} {b.nome}</span>
                    </button>
                  );
                })}
              </div>
              <span className={`casa-label${icons ? " ha-ico" : ""}`}>{icons && <span className="casa-ico">{icons} </span>}<span className="casa-nome">{nome}</span></span>
              {badges[key] && <span className="casa-badge">{badges[key]}</span>}
              {on && bubble && <span className="casa-bubble" role="status">{bubble}</span>}
            </div>
          );
        }
        const Tag = clickable ? "button" : "div";
        return (
          <Tag key={key} type={clickable ? "button" : undefined} onClick={clickable ? onClick : undefined} aria-label={clickable ? label : undefined} aria-pressed={agente ? Boolean(selected && members.includes(selected)) : undefined} className={`casa-room${on ? " on" : ""}${badges[key] ? " ha-badge" : ""}${isSelected ? " sel" : ""}${clickable ? " pick" : ""}`} style={roomStyle}>
            <span className={`casa-label${icons ? " ha-ico" : ""}`}>{icons && <span className="casa-ico">{icons} </span>}<span className="casa-nome">{nome}</span></span>
            {badges[key] && <span className="casa-badge">{badges[key]}</span>}
            {on && bubble && <span className="casa-bubble" role="status">{bubble}</span>}
          </Tag>
        );
      })}
    </div>
  );
}
