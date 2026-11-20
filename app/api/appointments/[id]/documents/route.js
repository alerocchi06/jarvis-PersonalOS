import { NextResponse } from "next/server";
import { addAppointmentDocument } from "@/lib/store";

// Allega un biglietto/documento a un appuntamento — chiamata dalla barra
// di cattura quando l'utente risponde "sì" alla domanda "vuoi caricare i
// biglietti?" (vedi classify.js, richiedeDocumento). Il file arriva già
// in base64 dal browser (FileReader), niente upload multipart: per
// allegati occasionali e piccoli (foto di un biglietto, non un archivio)
// non serve la complessità in più.
const MAX_BASE64_LENGTH = 6_000_000; // ~4.5MB di file vero, il limite pratico di un body su Vercel

export async function POST(request, { params }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);

  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : null;
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType : null;
  const dataBase64 = typeof body?.dataBase64 === "string" ? body.dataBase64 : null;

  if (!name || !mimeType || !dataBase64) {
    return NextResponse.json({ error: "servono name, mimeType e dataBase64" }, { status: 400 });
  }
  if (!mimeType.startsWith("image/") && mimeType !== "application/pdf") {
    return NextResponse.json({ error: "sono accettate solo immagini o PDF" }, { status: 400 });
  }
  if (dataBase64.length > MAX_BASE64_LENGTH) {
    return NextResponse.json({ error: "file troppo grande (massimo ~4.5MB)" }, { status: 400 });
  }

  const document = {
    id: crypto.randomUUID(),
    name,
    mimeType,
    dataBase64,
    uploadedAt: new Date().toISOString(),
  };

  const updated = await addAppointmentDocument(id, document);
  if (!updated) {
    return NextResponse.json({ error: "appuntamento non trovato" }, { status: 404 });
  }
  return NextResponse.json({ appointment: updated });
}
