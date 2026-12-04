// Liste condivise con i Jarvis collegati (dic 2026, idea 28: "una lista che vedono e spuntano anche Profilo2 e Profilo3"). Ogni lista vive
// nel Jarvis di chi la crea (profile.university.listeCondivise: lo stesso jsonb di arredo e missioni, nessuna migrazione); i Jarvis
// collegati (lib/link.js, linked_instances) la leggono e la cambiano chiamando /api/link/liste-sync con il loro segreto.
// Qui la parte PURA: le operazioni su un elenco di liste, controllate (provata in tests/listeCondivise.test.mjs).

export const MAX_LISTE = 10;
export const MAX_VOCI = 100;
const testo = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Le liste salvate, ripulite (qualsiasi cosa arrivi dal database). */
export function pulisci(liste) {
  return (Array.isArray(liste) ? liste : []).filter((l) => l?.id && l?.nome).slice(0, MAX_LISTE).map((l) => ({
    id: String(l.id).slice(0, 60),
    nome: testo(l.nome, 60),
    creata: l.creata || null,
    voci: (Array.isArray(l.voci) ? l.voci : []).filter((v) => v?.id && v?.testo).slice(0, MAX_VOCI).map((v) => ({
      id: String(v.id).slice(0, 60), testo: testo(v.testo, 140), fatto: v.fatto === true, da: v.da ? testo(v.da, 40) : null,
    })),
  }));
}

/**
 * Applica un'operazione e restituisce le liste nuove (o le stesse, se l'operazione non ha senso). `chi`: chi la fa (il nome del
 * Jarvis collegato, o null per il padrone di casa). Un Jarvis collegato non può creare né eliminare liste: solo usarle.
 *   { tipo: "nuova", id, nome } · { tipo: "elimina", lista } · { tipo: "aggiungi", lista, id, testo }
 *   { tipo: "spunta", lista, voce, fatto } · { tipo: "togli", lista, voce } · { tipo: "svuota-fatte", lista }
 */
export function applica(liste, op, { chi = null, adesso = null } = {}) {
  const base = pulisci(liste);
  const ospite = Boolean(chi);
  if (!op || typeof op !== "object") return base;
  if (op.tipo === "nuova") {
    const nome = testo(op.nome, 60);
    if (ospite || !nome || !op.id || base.length >= MAX_LISTE) return base;
    return [...base, { id: String(op.id).slice(0, 60), nome, creata: adesso, voci: [] }];
  }
  if (op.tipo === "elimina") return ospite ? base : base.filter((l) => l.id !== op.lista);
  return base.map((l) => {
    if (l.id !== op.lista) return l;
    if (op.tipo === "aggiungi") {
      const t = testo(op.testo, 140);
      if (!t || !op.id || l.voci.length >= MAX_VOCI || l.voci.some((v) => v.id === op.id)) return l;
      return { ...l, voci: [...l.voci, { id: String(op.id).slice(0, 60), testo: t, fatto: false, da: chi }] };
    }
    if (op.tipo === "spunta") return { ...l, voci: l.voci.map((v) => (v.id === op.voce ? { ...v, fatto: op.fatto !== false } : v)) };
    if (op.tipo === "togli") return { ...l, voci: l.voci.filter((v) => v.id !== op.voce) };
    if (op.tipo === "svuota-fatte") return { ...l, voci: l.voci.filter((v) => !v.fatto) };
    return l;
  });
}
