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

    const { pack, retryAfter, ...product } = found;
    const { before: report, ...fixes } = planFixes(pack);
    const headers = found.source === "snapshot" ? new Headers({ "Cache-Control": "no-store" }) : undefined;
    if (retryAfter) headers?.set("Retry-After", String(retryAfter));
    return Response.json({
      product: { ...product, quantity: pack.quantity },
      parts: pack.parts,
      complete: Boolean(pack.complete),
      report,
      fixes,
    }, { headers });
  } catch (error) {
    if (!isLookupError(error)) throw error;
    const headers = error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined;
    return Response.json(
      { error: error.kind, message: error.message },
      { status: error.status, headers },
    );
  }
}
