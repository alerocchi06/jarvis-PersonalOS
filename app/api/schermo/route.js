import { analisiFinestra } from "@/lib/analisiFinestra";
import { rispondiSuScreenshot } from "@/lib/siriScreenshot";

export const maxDuration = 60;

export async function POST(request) {
  return analisiFinestra(request, rispondiSuScreenshot);
}
