import { planFixes } from "../../../../lib/engine/fixes";
import { isLookupError } from "../../../../lib/off/client";
import { lookupPack } from "../../../../lib/pack-lookup";

type Context = { params: Promise<{ code: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const found = await lookupPack((await params).code);
    if (!found) {
      return Response.json(
        { error: "not_found", message: "That barcode was not found in Open Food Facts." },
        { status: 404 },
      );
    }

    const { pack, ...product } = found;
    const { before: report, ...fixes } = planFixes(pack);
    return Response.json({
      product: { ...product, quantity: pack.quantity },
      parts: pack.parts,
      complete: Boolean(pack.complete),
      report,
      fixes,
    }, found.source === "snapshot" ? { headers: { "Cache-Control": "no-store" } } : undefined);
  } catch (error) {
    if (!isLookupError(error)) throw error;
    const headers = error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined;
    return Response.json(
      { error: error.kind, message: error.message },
      { status: error.status, headers },
    );
  }
}
