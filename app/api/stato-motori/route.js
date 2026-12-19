import { NextResponse } from "next/server";
import { controllaIaLocale } from "@/lib/iaLocale";
import { freeLlmChain } from "@/lib/agents";

export const dynamic = "force-dynamic";

// Controllo leggero dei motori AI configurati (zero chiamate ai modelli):
// verifica solo se un eventuale motore locale (Ollama / MLX) risponde e quali motori cloud sono pronti.
export async function GET() {
  const locale = await controllaIaLocale(process.env, { timeoutMs: 1800 });
  const gratuiti = freeLlmChain(process.env).filter((c) => !c.locale).map((c) => c.provider);
  return NextResponse.json({
    locale,
    gratuiti,
    claude: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}
