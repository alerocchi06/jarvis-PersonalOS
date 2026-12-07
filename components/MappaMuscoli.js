"use client";

import { useEffect, useRef, useState } from "react";
import { partiDaGruppi, gradino, PARTI } from "@/lib/mappaMuscoli";

// La mappa del corpo, davanti e dietro, con i muscoli che si accendono secondo le serie fatte. Dal 7 dic 2026 è un corpo anatomico
// in bianco e nero ("lo voglio uguale"): due immagini preparate da BodyParts3D (scripts/disegna-corpo.mjs), una col disegno
// (public/muscoli/corpo.png) e una che dice a quale muscolo appartiene ogni punto (public/muscoli/parti.png, rosso = numero della
// parte). Qui si tinge il disegno su un canvas: nessun modello e nessuna libreria. Toccare un muscolo ne dice nome e serie.
const NOMI = { collo: "Collo", trapezi: "Trapezi", spalle: "Spalle", petto: "Petto", bicipiti: "Bicipiti", tricipiti: "Tricipiti", avambracci: "Avambracci", addome: "Addome", dorsali: "Dorsali", lombari: "Lombari", glutei: "Glutei", quadricipiti: "Quadricipiti", femorali: "Femorali", polpacci: "Polpacci" };
const FORZA = [0, 0.4, 0.6, 0.8, 1];

const carica = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
let immagini = null;   // lette una volta sola per tutta l'app
const leggiImmagini = () => (immagini ||= Promise.all([carica("/muscoli/corpo.png"), carica("/muscoli/parti.png")]).then(([corpo, parti]) => {
  const c = document.createElement("canvas");
  c.width = corpo.width; c.height = corpo.height;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(corpo, 0, 0);
  const base = x.getImageData(0, 0, c.width, c.height);
  x.clearRect(0, 0, c.width, c.height);
  x.drawImage(parti, 0, 0);
  return { w: c.width, h: c.height, base, mappa: x.getImageData(0, 0, c.width, c.height).data };
}).catch((e) => { immagini = null; throw e; }));

const colore = (el) => {
  const m = getComputedStyle(el).getPropertyValue("--accent").trim().match(/^#([0-9a-f]{6})$/i);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [255, 122, 77];
};

export default function MappaMuscoli({ distribuzione, giorni = 7 }) {
  const { parti, senzaParte, max } = partiDaGruppi(distribuzione);
  const [scelto, setScelto] = useState(null);
  const [img, setImg] = useState(null);
  const tela = useRef(null);
  useEffect(() => { let vivo = true; leggiImmagini().then((x) => vivo && setImg(x)).catch(() => {}); return () => { vivo = false; }; }, []);

  const firma = PARTI.map((p) => gradino(parti[p] || 0, max)).join("");
  useEffect(() => {
    const c = tela.current;
    if (!c || !img) return;
    const [r, g, b] = colore(c);
    const out = new ImageData(new Uint8ClampedArray(img.base.data), img.w, img.h);
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      const parte = img.mappa[i + 3] > 200 ? img.mappa[i] : 0;   // 0 = non è un muscolo che si accende
      if (!parte || parte > PARTI.length) continue;
      const forza = Math.max(FORZA[Number(firma[parte - 1])], scelto === PARTI[parte - 1] ? 0.3 : 0);
      if (!forza) continue;
      const luce = 0.35 + (d[i] / 255) * 0.85;   // il rilievo del disegno resta sotto il colore
      d[i] += (Math.min(255, r * luce) - d[i]) * forza;
      d[i + 1] += (Math.min(255, g * luce) - d[i + 1]) * forza;
      d[i + 2] += (Math.min(255, b * luce) - d[i + 2]) * forza;
    }
    c.getContext("2d").putImageData(out, 0, 0);
  }, [img, firma, scelto]);

  function tocca(e) {
    if (!img) return;
    const q = tela.current.getBoundingClientRect();
    const x = Math.floor(((e.clientX - q.left) / q.width) * img.w);
    const y = Math.floor(((e.clientY - q.top) / q.height) * img.h);
    const i = (y * img.w + x) * 4;
    const nome = img.mappa[i + 3] > 200 ? PARTI[img.mappa[i] - 1] : null;
    setScelto((s) => (!nome || s === nome ? null : nome));
  }

  const allenati = Object.keys(parti).sort((a, b) => parti[b] - parti[a]);
  const riassunto = allenati.length ? allenati.map((p) => `${NOMI[p]} ${parti[p]}`).join(", ") : "nessun muscolo";
  const nota = scelto ? `${NOMI[scelto]} · ${parti[scelto] ? `${parti[scelto]} serie` : "riposo"}` : "Tocca un muscolo";

  return (
    <div className="mappa-corpo">
      <p className="mappa-corpo-nota" aria-live="polite">{nota}</p>
      <canvas ref={tela} width={img?.w || 900} height={img?.h || 1000} onClick={tocca} role="img" aria-label={`Muscoli allenati negli ultimi ${giorni} giorni: ${riassunto}`} />
      <div className="mappa-corpo-scala" aria-hidden="true"><span>poche serie</span><i className="mc-g1" /><i className="mc-g2" /><i className="mc-g3" /><i className="mc-g4" /><span>tante</span></div>
      {senzaParte > 0 && <p className="mappa-corpo-extra">Più {senzaParte} serie di cardio o corpo intero, che non hanno un muscolo solo.</p>}
      <p className="mappa-corpo-fonte">Anatomia: BodyParts3D, © DBCLS, licenza CC BY 4.0.</p>
    </div>
  );
}
