import { parseBarcode } from "./barcode";
import { parseProduct, type Product } from "./product";

const origin = "https://world.openfoodfacts.org";
const fields = ["code", "product_name", "brands", "quantity", "packagings", "packagings_complete"];
const readInterval = 5_000;
const timeout = 8_000;
const queueCapacity = 3;
const cacheCapacity = 512;
const productTtl = 24 * 60 * 60 * 1000;
const missingTtl = 5 * 60 * 1000;
const lookupErrorTag = Symbol.for("packgrade.lookupError");

const lookupErrors = {
  invalid: { status: 400, message: "Enter a barcode with 6 to 14 digits." },
  unconfigured: { status: 503, message: "Live barcode lookup is awaiting configuration." },
  limited: { status: 429, message: "Barcode lookup is busy. Please try again shortly." },
  unavailable: { status: 503, message: "Open Food Facts is temporarily unavailable. Please try again." },
} as const;

export class LookupError extends Error {
  readonly [lookupErrorTag] = true;
  readonly status: number;

  constructor(readonly kind: keyof typeof lookupErrors, readonly retryAfter?: number) {
    super(lookupErrors[kind].message);
    this.name = "LookupError";
    this.status = lookupErrors[kind].status;
  }
}

export function isLookupError(error: unknown): error is LookupError {
  // The API and report page can load separate copies of the class.
  return error !== null && typeof error === "object"
    && lookupErrorTag in error && error[lookupErrorTag] === true;
}

function retrySeconds(header: string | null) {
  if (!header) return 60;
  const seconds = /^\d+$/.test(header) ? Number(header) : (Date.parse(header) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : 60;
}

export function createProductLookup({
  userAgent,
  request = (url, init) => fetch(url, init),
}: {
  userAgent: () => string | undefined;
  request?: typeof fetch;
}) {
  const cache = new Map<string, { product: Product | null; expires: number }>();
  const pending = new Map<string, Promise<Product | null>>();
  let queue: Promise<unknown> = Promise.resolve();
  let nextRead = 0;
  let cooldown: { until: number; kind: "limited" | "unavailable" } | undefined;

  function checkCooldown(now: number) {
    if (cooldown && now < cooldown.until) {
      throw new LookupError(cooldown.kind, Math.ceil((cooldown.until - now) / 1000));
    }
  }

  function store(barcode: string, product: Product | null) {
    if (cache.size >= cacheCapacity) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(barcode, { product, expires: Date.now() + (product ? productTtl : missingTtl) });
  }

  async function read(barcode: string, agent: string) {
    const time = Date.now();
    checkCooldown(time);
    const wait = nextRead - time;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    nextRead = Date.now() + readInterval;

    const url = new URL(`/api/v3/product/${barcode}`, origin);
    url.searchParams.set("fields", fields.join(","));
    url.searchParams.set("tags_lc", "en");
    url.searchParams.set("product_type", "food");

    let response: Response;
    try {
      response = await request(url, {
        headers: { Accept: "application/json", "User-Agent": agent },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new LookupError("unavailable");
    }

    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 404) return null;
      if (response.status === 429 || (response.status === 503 && response.headers.has("Retry-After"))) {
        const retryAfter = retrySeconds(response.headers.get("Retry-After"));
        const kind = response.status === 429 ? "limited" : "unavailable";
        cooldown = { until: Date.now() + retryAfter * 1000, kind };
        throw new LookupError(kind, retryAfter);
      }
      throw new LookupError("unavailable");
    }

    const parsed = parseProduct(await response.json().catch(() => undefined), barcode);
    if (parsed === undefined) throw new LookupError("unavailable");
    return parsed;
  }

  return async function lookup(input: string) {
    const barcode = parseBarcode(input);
    if (!barcode) throw new LookupError("invalid");

    const cached = cache.get(barcode);
    if (cached) {
      cache.delete(barcode);
      if (cached.expires > Date.now()) {
        cache.set(barcode, cached);
        return cached.product;
      }
    }
    const shared = pending.get(barcode);
    if (shared) return shared;

    const agent = userAgent()?.trim();
    if (!agent || /[\r\n]/.test(agent)) throw new LookupError("unconfigured");
    checkCooldown(Date.now());
    if (pending.size >= queueCapacity) throw new LookupError("limited", readInterval / 1000);

    // Serialize misses and keep duplicate requests behind the same fetch.
    const task = queue.then(() => read(barcode, agent)).then((product) => {
      store(barcode, product);
      return product;
    }).finally(() => pending.delete(barcode));
    pending.set(barcode, task);
    queue = task.catch(() => undefined);
    return task;
  };
}

const server = globalThis as typeof globalThis & { packGradeProductLookup?: ReturnType<typeof createProductLookup> };

export const lookupProduct = server.packGradeProductLookup ??=
  createProductLookup({ userAgent: () => process.env.OFF_USER_AGENT });
