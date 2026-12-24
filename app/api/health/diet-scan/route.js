import { NextResponse, after } from "next/server";
import { preparaCache } from "@/lib/shoppingList";
import { updateState, readProfile, salvaDietaSpesa } from "@/lib/store";
import { extractDietPlan } from "@/lib/dietScan";
import { validateImagePayload } from "@/lib/imageUpload";

export const maxDuration = 60;

const MAX_TESTO = 80_000; // circa 20 pagine di scheda
const MAX_IMAGES = 6; // una scheda dieta è raramente più di qualche pagina

// Legge una o più foto della scheda del nutrizionista e sostituisce
// profile.dietPlan per intero — non un merge parziale: una scheda nuova
// rimpiazza quella vecchia, come quando il dottore ne consegna una nuova
// di persona.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const rawImages = Array.isArray(body?.images) ? body.images : [];
  // il testo di un PDF o di un file di testo (letto dal telefono): al posto delle foto, o insieme
  const testo = typeof body?.testo === "string" ? body.testo.trim().slice(0, MAX_TESTO) : "";
  if (rawImages.length === 0 && testo.length < 200) {
    return NextResponse.json({ error: testo ? "il file ha troppo poco testo: se è una scansione, caricane una foto" : "serve almeno una foto o un file" }, { status: 400 });
  }
  if (rawImages.length > MAX_IMAGES) {
    return NextResponse.json({ error: `al massimo ${MAX_IMAGES} foto per volta` }, { status: 400 });
  }

  const images = [];
  for (const img of rawImages) {
    const { error, base64Image, mediaType } = validateImagePayload(img);
    if (error) return NextResponse.json({ error }, { status: 400 });
    images.push({ base64Image, mediaType });
  }

  const dietPlan = await extractDietPlan(images, testo);
  if (!dietPlan) {
    return NextResponse.json({ error: "non sono riuscito a leggere questa scheda — riprova con foto più nitide o con un file diverso" }, { status: 502 });
  }

  const updated = await updateState((state) => {
    // Se la dieta specifica un target d'acqua, l'abitudine "Acqua" segue —
    // niente più un obiettivo a bicchieri scelto a caso, ma le bottiglie
    // vere che servono per arrivarci (bottleSizeLiters, modificabile in
    // Abitudini). Tocca solo quell'abitudine, e solo se la scheda dà
    // davvero un numero — altrimenti resta quello che c'era.
    const habits = dietPlan.target.waterLiters
      ? state.profile.habits.map((h) => {
          if (h.id !== "acqua" || h.type !== "counter") return h;
          const bottleSizeLiters = h.bottleSizeLiters || 0.5;
          return { ...h, bottleSizeLiters, goal: Math.max(1, Math.round(dietPlan.target.waterLiters / bottleSizeLiters)) };
        })
      : state.profile.habits;
    // L'obiettivo di calorie dell'app segue la scheda nuova: prima restava quello vecchio e i conti (barra, "ancora disponibili") sbagliavano.
    const kcal = Math.round(Number(dietPlan.target?.kcal));
    const calorieGoal = Number.isFinite(kcal) && kcal > 0 ? kcal : state.profile.calorieGoal;
    return { ...state, profile: { ...state.profile, dietPlan, habits, calorieGoal } };
  });

  // La dieta è nuova: si leggono subito i suoi pasti, in sottofondo, così "Genera lista della spesa" è poi immediato.
  after(async () => {
    try {
      const cache = await preparaCache(dietPlan);
      if (!cache) return;
      const { dietPlan: attuale } = await readProfile();
      if (attuale) await salvaDietaSpesa({ dietPlan: { ...attuale, ingredientiCache: { ...attuale.ingredientiCache, ...cache } } });
    } catch (error) {
      console.error("preparazione della lista della spesa fallita:", error);
    }
  });

  return NextResponse.json({ dietPlan: updated.profile.dietPlan, habits: updated.profile.habits, calorieGoal: updated.profile.calorieGoal });
}

export async function DELETE() {
  try {
    await salvaDietaSpesa({ dietPlan: null });
    return NextResponse.json({ dietPlan: null });
  } catch (error) {
    console.error("DELETE /api/health/diet-scan fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
