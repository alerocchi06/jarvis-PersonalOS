import { getPreferenceValues, LaunchProps, showHUD, showToast, Toast } from "@raycast/api";

// Comando "no-view": si scrive dal launcher di Raycast stesso
// ("Cattura per Jarvis ho speso 20 euro pranzo", Invio) e non apre mai
// una finestra propria — la stessa velocità della barra di cattura
// nell'app, ma senza aprire il browser. Il testo va dritto a
// POST /api/capture (@/app/api/capture/route.js), la stessa rotta che
// usa la barra di cattura dell'app: nessuna logica di smistamento
// duplicata qui, Jarvis decide da solo dove va la frase.
interface Preferences {
  baseUrl: string;
  apiSecret: string;
}

interface Arguments {
  text: string;
}

// Nomi leggibili delle nove destinazioni (lib/classify.js) — solo per
// mostrare dove è finita la cattura, non serve altro qui.
const DESTINATION_LABELS: Record<string, string> = {
  task: "Task",
  persone: "Persone",
  finanze: "Finanze",
  nutrizione: "Nutrizione",
  salute: "Salute",
  obiettivi: "Obiettivi",
  memoria: "Memoria",
  debiti: "Debiti",
  calendario: "Calendario",
};

export default async function Command(props: LaunchProps<{ arguments: Arguments }>) {
  const { baseUrl, apiSecret } = getPreferenceValues<Preferences>();
  const text = props.arguments.text?.trim();

  if (!text) {
    await showHUD("⚠️ Scrivi qualcosa da catturare");
    return;
  }

  const toast = await showToast({ style: Toast.Style.Animated, title: "Jarvis sta pensando…" });

  try {
    const url = `${baseUrl.replace(/\/$/, "")}/api/capture`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Lo stesso segreto che protegge le rotte API senza cookie di
        // sessione (vedi proxy.js) — mai la password di accesso: quella
        // apre l'app nel browser, questo apre solo le API.
        "x-api-secret": apiSecret,
      },
      body: JSON.stringify({ text }),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok || !data || data.error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Cattura non riuscita";
      toast.message = data?.error || `${res.status}`;
      return;
    }

    const dest = DESTINATION_LABELS[data.destinazione] || data.destinazione || "Jarvis";
    toast.style = Toast.Style.Success;
    toast.title = `✓ ${dest}`;
    toast.message = data.titolo || text;
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Non sono riuscito a raggiungere Jarvis";
    toast.message = error instanceof Error ? error.message : String(error);
  }
}
