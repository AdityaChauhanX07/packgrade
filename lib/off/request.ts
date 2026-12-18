const lookupErrorTag = Symbol.for("packgrade.lookupError");

const lookupErrors = {
  invalid: { status: 400, message: "Enter a barcode with 6 to 14 digits." },
  "invalid-search": { status: 400, message: "Enter a product name with 2 to 80 characters." },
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

export type OffConnection = { userAgent: () => string | undefined; request?: typeof fetch };

export function packGradeUserAgent() {
  const agent = process.env.OFF_USER_AGENT?.trim();
  return agent && !/[\r\n]/.test(agent) ? agent : "PackGrade/0.1 (https://packgrade-arbiter.vercel.app)";
}

type OffReader<T> = OffConnection & {
  interval: number;
  timeout: number;
  queueCapacity: number;
  cacheCapacity: number;
  cacheFor: (value: T) => number;
  urlFor: (key: string) => URL;
  parse: (body: unknown, key: string) => T | undefined;
  notFound?: T;
};

export function createOffReader<T>({
  userAgent, request = (url, init) => fetch(url, init),
  interval, timeout, queueCapacity, cacheCapacity,
  cacheFor, urlFor, parse, notFound,
}: OffReader<T>) {
  const cache = new Map<string, { value: T; expires: number }>();
  const pending = new Map<string, Promise<T>>();
  let queue: Promise<unknown> = Promise.resolve();
  let nextRead = 0;
  let cooldown: { until: number; kind: "limited" | "unavailable" } | undefined;

  function checkCooldown(now: number) {
    if (cooldown && now < cooldown.until) {
      throw new LookupError(cooldown.kind, Math.ceil((cooldown.until - now) / 1000));
    }
  }

  async function read(key: string, agent: string) {
    const time = Date.now();
    checkCooldown(time);
    const wait = nextRead - time;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    nextRead = Date.now() + interval;

    let response: Response;
    try {
      response = await request(urlFor(key), {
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
      if (response.status === 404 && notFound !== undefined) return notFound;
      if (response.status === 429 || (response.status === 503 && response.headers.has("Retry-After"))) {
        const retryAfter = retrySeconds(response.headers.get("Retry-After"));
        const kind = response.status === 429 ? "limited" : "unavailable";
        cooldown = { until: Date.now() + retryAfter * 1000, kind };
        throw new LookupError(kind, retryAfter);
      }
      throw new LookupError("unavailable");
    }

    const parsed = parse(await response.json().catch(() => undefined), key);
    if (parsed === undefined) throw new LookupError("unavailable");
    return parsed;
  }

  return async function lookup(key: string) {
    const cached = cache.get(key);
    if (cached) {
      cache.delete(key);
      if (cached.expires > Date.now()) {
        cache.set(key, cached);
        return cached.value;
      }
    }
    const shared = pending.get(key);
    if (shared) return shared;

    const agent = userAgent()?.trim();
    if (!agent || /[\r\n]/.test(agent)) throw new LookupError("unconfigured");
    checkCooldown(Date.now());
    if (pending.size >= queueCapacity) throw new LookupError("limited", Math.ceil(interval / 1000));

    // Keep distinct misses in order and let duplicate requests share one fetch.
    const task = queue.then(() => read(key, agent)).then((value) => {
      if (cache.size >= cacheCapacity) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(key, { value, expires: Date.now() + cacheFor(value) });
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, task);
    queue = task.catch(() => undefined);
    return task;
  };
}
