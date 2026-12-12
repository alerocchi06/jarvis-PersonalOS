import { NextResponse } from "next/server";
import { macAllowed } from "@/lib/macAuth";
import { updateState } from "@/lib/store";

export const dynamic = "force-dynamic";

// Il micro-ponte sul Mac comunica lo stato vivo (battito ogni ~60s o quando un bot inizia/finisce un lavoro).
// Salvato dentro profile.university.mausbotStato: nessuna migrazione SQL necessaria.
export async function POST(request) {
  if (!macAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "corpo non valido" }, { status: 400 });

  const bots = Array.isArray(body.bots)
    ? body.bots.slice(0, 12).map((b) => ({
        nome: String(b?.nome || "").trim().slice(0, 30),
        ruolo: String(b?.ruolo || "").trim().slice(0, 80),
        stanza: String(b?.stanza || "generale").trim().slice(0, 30),
        icona: String(b?.icona || "🤖").trim().slice(0, 4),
      })).filter((b) => b.nome)
    : undefined;

  const docs = Array.isArray(body.docs)
    ? body.docs.slice(0, 60).map((d) => ({
        nome: String(d?.nome || "").trim().slice(0, 90),
        cartella: String(d?.cartella || "Generale").trim().slice(0, 50),
        mtime: Number.isFinite(Number(d?.mtime)) ? Number(d.mtime) : 0,
      })).filter((d) => d.nome)
    : undefined;

  const stato = {
    aggiornatoAt: new Date().toISOString(),
    openmausbotAperto: body.openmausbotAperto === true,
    occupato: typeof body.occupato === "string" && body.occupato.trim() ? body.occupato.trim().slice(0, 40) : null,
    ...(bots ? { bots } : {}),
    ...(docs !== undefined ? { docs } : {}),
  };

  try {
    await updateState((st) => {
      const uni = st.profile.university || {};
      const prev = uni.mausbotStato || {};
      return {
        ...st,
        profile: {
          ...st.profile,
          university: {
            ...uni,
            mausbotStato: { ...prev, ...stato },
          },
        },
      };
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("mac/mausbot-stato fallita:", error);
    return NextResponse.json({ error: "errore interno" }, { status: 500 });
  }
}
