import type { AuditRow } from "../../../lib/audit";
import { holdEstimatedWeights, planFixes } from "../../../lib/engine/fixes";
import { isLookupError } from "../../../lib/off/client";
import { lookupPack } from "../../../lib/pack-lookup";
import { parsePackCode } from "../../../lib/pack-code";

export const maxDuration = 60;
const batchLimit = 20;

async function auditProduct(code: string): Promise<AuditRow> {
  try {
    const entry = await lookupPack(code);
    if (!entry) return { code, status: "not-found", message: "Barcode not found." };

    const { before, after, dropIns } = planFixes(entry.pack);
    if (before.score === null || before.grade === null) {
      return { code, name: entry.name, status: "no-data", message: "No packaging data to grade.",
        capturedAt: entry.capturedAt, retryAfter: entry.retryAfter };
    }

    const { score, grade, totalGrams, recyclableGrams } = before;
    const { parts, complete, quantity } = entry.pack;
    return {
      code, score, grade, name: entry.name, status: "graded",
      beforeGrams: Math.max(0, totalGrams - recyclableGrams),
      afterGrams: Math.max(0, totalGrams - (after?.recyclableGrams ?? recyclableGrams)),
      confidence: before.confidence.level,
      changes: dropIns.map(({ label }) => label),
      fixPlan: dropIns.length ? {
        pack: holdEstimatedWeights({ parts, complete, quantity }, before.parts),
        swaps: dropIns.map(({ partIndex, label, material, shape }) => ({ partIndex, label, material, shape })),
      } : undefined,
      capturedAt: entry.capturedAt,
      retryAfter: entry.retryAfter,
    };
  } catch (error) {
    if (!isLookupError(error)) throw error;
    return { code, status: "unavailable", message: error.message, retryAfter: error.retryAfter };
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const inputs: unknown = body?.codes;
  if (!Array.isArray(inputs) || inputs.length === 0 || inputs.length > batchLimit) {
    return Response.json({ message: `Supply between 1 and ${batchLimit} barcode or demo codes.` }, { status: 400 });
  }

  const codes: string[] = [];
  for (const input of inputs) {
    const code = typeof input === "string" ? parsePackCode(input) : null;
    if (!code || codes.includes(code)) {
      return Response.json({ message: "Supply unique, valid barcode or demo codes." }, { status: 400 });
    }
    codes.push(code);
  }

  const encoder = new TextEncoder();
  let index = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (request.signal.aborted) {
        controller.close();
        return;
      }
      // Pull one barcode at a time so a slow lookup does not start a second request.
      const row = await auditProduct(codes[index++]);
      if (cancelled) return;
      if (request.signal.aborted) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(JSON.stringify(row) + "\n"));
      if (index === codes.length) controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
