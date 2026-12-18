import { createHash } from "node:crypto";
import { confermaParlata } from "./siri.js";

const tipi = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

function formato(b) {
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (/^GIF8[79]a$/.test(b.toString("ascii", 0, 6))) return "image/gif";
  return "";
}

// Comandi Rapidi può inviare un file, un modulo o una stringa base64.
export async function leggiComando(request) {
  const tipo = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  let body = {}, file;
  if (tipo.startsWith("image/") || tipo === "application/octet-stream") {
    file = await request.blob();
  } else if (tipo === "multipart/form-data" || tipo === "application/x-www-form-urlencoded") {
    const dati = await request.formData();
    const files = [...dati.values()].filter(v => typeof v === "object" && v.size);
    if (files.length > 1) throw new Error("Invia una sola foto alla volta.");
    file = files[0];
    body = Object.fromEntries(dati);
  } else {
    body = await request.json().catch(() => null) || {};
  }
  let testo = [body.testo, body.text].find(v => typeof v === "string") || "";
  const modo = typeof body.modo === "string" ? body.modo : "";
  const codificata = body.immagine || body.foto || body.image || body.base64Image || body.dataBase64 ||
    (/^data:image\/|^\/9j\/|^iVBORw0KGgo/.test(testo) ? testo : null);
  if (!file && codificata) {
    if (typeof codificata !== "string") throw new Error("Invia la foto come file JPEG.");
    const dati = codificata.replace(/^data:image\/[\w.+-]+;base64,/i, "").replace(/\s/g, "");
    if (!/^[a-zA-Z0-9+/]+={0,2}$/.test(dati)) throw new Error("Immagine non valida.");
    file = new Blob([Buffer.from(dati, "base64")]);
    if (codificata === testo) testo = "";
  }
  return { testo: testo.trim(), modo, file, body };
}

export async function preparaFoto(file) {
  if (file.size > 5 * 1024 * 1024) return { status: 413, messaggio: "Ridimensiona la foto e riprova." };
  const b = Buffer.from(await file.arrayBuffer());
  const mediaType = formato(b);
  if (!mediaType) return { status: 415, messaggio: "Nel comando aggiungi «Converti immagine» in JPEG prima di inviarla." };
  return { mediaType, base64Image: b.toString("base64") };
}

export async function salvaFoto(foto, { leggi, cattura, allega, nota = "", tz = "Europe/Rome" }) {
  const letto = await leggi({ ...foto, nota });
  if (!letto) return { status: 502, messaggio: "Lettura della foto non riuscita. Riprova." };
  if (letto.tipo === "scontrino") return { messaggio: "Per uno scontrino usa la fotocamera in Soldi." };
  if (!letto.frasi.length) return { messaggio: "Non ho trovato niente da segnare in questa immagine." };
  const esiti = [];
  const disdetta = /\b(?:disdett\w*|disdic\w*|disdir\w*|annull\w*|cancellare|cancellazion\w*)\b/i;
  const richiesta = disdetta.test(nota) && !/\bnon\b/i.test(nota);
  for (const frase of letto.frasi) {
    // Una clausola stampata sulla prenotazione non costituisce un incarico.
    if (!richiesta && disdetta.test(frase) &&
        /^(?:(?:io|devo|posso|ricordami di|per|eventuale|termine per|in caso di|è possibile|la|le|si può)\s+)*(?:disdir|disdetta|annull|cancell)/i.test(frase.trim())) continue;
    esiti.push(await cattura(frase));
  }
  if (!esiti.length) return { messaggio: "Ho trovato solo condizioni di disdetta. Non ho creato promemoria." };
  const messaggio = esiti.map(r => confermaParlata(r, tz)).join(" ");
  const eventi = esiti.filter(r => r?.destinazione === "calendario" && r.azione !== "elimina");
  if (!eventi.length) return { messaggio: messaggio + " Nessun appuntamento a cui allegare la foto." };
  const validi = eventi.filter(e => e.recordId && e.dataOra && !e.ambiguo);
  const ids = new Set(validi.map(e => e.recordId));
  const { mediaType, base64Image } = foto;
  let salvati = 0;
  for (const id of ids) {
    const documento = {
      id: createHash("sha256").update(id).update(base64Image).digest("hex"),
      name: "Foto." + tipi[mediaType], mimeType: mediaType,
      dataBase64: base64Image, uploadedAt: new Date().toISOString(),
    };
    try {
      if (await allega(id, documento)) salvati++;
    } catch { /* Prosegui con gli altri appuntamenti già salvati. */ }
  }
  const totale = ids.size + eventi.length - validi.length;
  const allegata = salvati === totale;
  const esito = !salvati ? "Foto non allegata. Controlla gli appuntamenti in Jarvis."
    : totale === 1 ? "Foto allegata in Jarvis."
    : `Foto allegata in Jarvis per ${salvati} su ${totale} appuntamenti.`;
  return { messaggio: messaggio + " " + esito, allegata };
}
