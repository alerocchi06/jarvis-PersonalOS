import { rispostaMemoria, chiediSuNota } from "@/lib/rispostaMemoria";
import { recordApiCall } from "@/lib/store";

export const maxDuration = 30;

export async function POST(request) {
  return rispostaMemoria(request, (dati) => chiediSuNota(dati, { record: recordApiCall }));
}
