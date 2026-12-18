import { findAlternatives } from "../../../lib/alternatives";
import { lookupProduct } from "../../../lib/off/client";
import { parseBarcode } from "../../../lib/off/barcode";
import { isLookupError } from "../../../lib/off/request";

export const maxDuration = 60;

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams.get("code") ?? "";
  const code = parseBarcode(input);
  if (!code) return Response.json({ message: "Enter a valid food product barcode." }, { status: 400 });

  try {
    const startedAt = Date.now();
    const source = await lookupProduct(code);
    if (!source) return Response.json({ message: "Barcode not found." }, { status: 404 });
    return Response.json(await findAlternatives(source, { startedAt }));
  } catch (error) {
    if (!isLookupError(error)) throw error;
    return Response.json({ message: error.kind === "limited" ? "Alternatives are busy. Try again shortly." : error.message }, {
      status: error.status,
      headers: error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined,
    });
  }
}
