import { NextResponse } from "next/server";
import { giorniDelViaggio, previsioneViaggio } from "@/lib/viaggio";

// Il meteo previsto per un viaggio (Open-Meteo, gratuito e senza chiave): trova la città dal nome, poi prende la previsione dei
// giorni del viaggio che rientrano nei prossimi 16. Parte solo quando premi "Vedi il meteo" — non al caricamento della pagina.
export async function GET(request) {
  const p = new URL(request.url).searchParams;
  const luogo = (p.get("luogo") || "").trim().slice(0, 80);
  const giorni = giorniDelViaggio(p.get("da") || null, p.get("a") || null);
  if (luogo.length < 2) return NextResponse.json({ error: "manca la destinazione" }, { status: 400 });
  if (giorni.length === 0) return NextResponse.json({ error: "il viaggio non ha date" }, { status: 400 });
  try {
    const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(luogo)}&count=1&language=it&format=json`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
    const posto = geo?.results?.[0];
    if (!posto) return NextResponse.json({ error: `non trovo «${luogo}» sulla mappa` }, { status: 404 });
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${posto.latitude}&longitude=${posto.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=16&timezone=auto`;
    const meteo = await fetch(url, { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
    const giorniMeteo = previsioneViaggio(meteo?.daily, giorni);
    return NextResponse.json({ posto: [posto.name, posto.country].filter(Boolean).join(", "), giorni: giorniMeteo, fuoriPortata: giorniMeteo.length === 0 });
  } catch (error) {
    return NextResponse.json({ error: "il servizio del meteo non risponde: riprova tra poco" }, { status: 502 });
  }
}
