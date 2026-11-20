// Gli appunti caricati restano QUI, nel browser di questo dispositivo (IndexedDB): nessun server li
// conserva. A Groq arrivano solo i pezzi pertinenti alla domanda, al momento della domanda. Solo browser.
const NOME = "jarvis-appunti";
const STORE = "docs";

function apri() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NOME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const tx = async (modo, fn) => {
  const db = await apri();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, modo);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
  });
};

export const elenca = async () => ((await tx("readonly", (s) => s.getAll())) || []).sort((a, b) => b.aggiunto - a.aggiunto);
export const salva = (doc) => tx("readwrite", (s) => s.put(doc));
export const togli = (id) => tx("readwrite", (s) => s.delete(id));

// Tutti i pezzi (di una materia, o di tutte), con il nome del file davanti.
export async function tuttiIPezzi(materia = "") {
  const docs = await elenca();
  return docs.filter((d) => !materia || d.materia === materia).flatMap((d) => d.chunks.map((c) => ({ doc: d.nome, pagina: c.pagina, testo: c.testo })));
}
