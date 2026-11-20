// Esegue le regole "se… allora…" (lib/automazioni.js) quando succede qualcosa: una spesa registrata, un task chiuso,
// un'abitudine completata, il peso o il sonno registrati. Lato SERVER, dopo che la scrittura vera è già andata a buon
// fine. Non blocca mai niente: se qualcosa va storto si scrive nel log e l'azione originale resta com'era.
// Le azioni sono solo due, tutte dentro l'app: creare un task per oggi o salvare una nota in memoria.
import { readProfile, readTasks, addTask, updateState } from "@/lib/store";
import { azioniDa } from "@/lib/automazioni";
import { categoryOf } from "@/lib/expenseCategories";

export async function eseguiAutomazioni(evento) {
  try {
    const profilo = await readProfile();
    const regole = profilo.automationRules || [];
    if (!regole.length) return 0;
    const ev = evento.tipo === "spesa" && !evento.categoria ? { ...evento, categoria: categoryOf(evento.testo, profilo.expenseRules || []) } : evento;
    const azioni = azioniDa(regole, ev);
    if (!azioni.length) return 0;
    const adesso = new Date().toISOString();
    let fatte = 0;
    for (const a of azioni) {
      if (a.azione === "crea_task") {
        // lo stesso task già aperto non si duplica (una regola che scatta due volte di fila)
        const aperti = await readTasks();
        if (aperti.some((t) => !t.completedAt && t.title === a.testo)) continue;
        await addTask({ id: crypto.randomUUID(), title: a.testo, note: `Creato dalla regola «${a.nome}»`, fascia: "oggi", recurrence: null, createdAt: adesso });
        fatte++;
      } else if (a.azione === "nota") {
        await updateState((state) => ({ ...state, memory: [...state.memory, { id: crypto.randomUUID(), text: a.testo, source: "memoria", createdAt: adesso }] }));
        fatte++;
      }
    }
    return fatte;
  } catch (error) {
    console.error("automazioni fallite (non bloccante):", error);
    return 0;
  }
}
