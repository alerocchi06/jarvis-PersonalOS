// Apre il Cibo (la tab "Cibo" di Corpo) da altrove: dalla Home (riquadro del pasto) e dalla cucina della casa. Un posto solo per la chiave
// di localStorage e per l'evento che ScreenCorpo ascolta ("jarvis:corpo-tab"). Solo lato client.
export function vaiAlCibo(onChangeScreen) {
  try { localStorage.setItem("jarvis:corpo-tab", "cibo"); } catch {}
  onChangeScreen?.("corpo");
  window.dispatchEvent(new CustomEvent("jarvis:corpo-tab", { detail: "cibo" }));
}
