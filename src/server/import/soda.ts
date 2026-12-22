import { ImportError } from "./errors.ts";

// A read-only client for data.texas.gov SODA endpoints (T2 plan § 5).
// Sources: https://dev.socrata.com/docs/app-tokens.html (X-App-Token header),
// https://dev.socrata.com/docs/queries/order.html (stable paging needs $order),
// https://dev.socrata.com/docs/response-codes.html (429, 500, 202).

export const SODA_BASE_URL = "https://data.texas.gov";

export type SodaOptions = {
  appToken?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxAttempts?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

/** `where` is a SoQL filter built by our own code from validated values, never from user input. */
export type PageQuery = { select: readonly string[]; order: string; limit: number; offset: number; where?: string };

export type SodaClient = {
  fetchRowsUpdatedAt(datasetId: string): Promise<Date>;
  fetchCount(datasetId: string, where?: string): Promise<number>;
  fetchPage(datasetId: string, query: PageQuery): Promise<unknown[]>;
  /** The largest value of one field, as SODA returns it, or null for an empty dataset. */
  fetchMax(datasetId: string, field: string): Promise<string | null>;
};

const BACKOFF_BASE_MS = 2_000;
const RETRY_AFTER_CAP_MS = 60_000;

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 202 || status >= 500;
}

function failureKind(err: unknown): string {
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) return "timeout";
  return "network error";
}

function retryAfterMs(res: Response): number | null {
  const seconds = Number(res.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1_000, RETRY_AFTER_CAP_MS) : null;
}

export function createSodaClient(options: SodaOptions = {}): SodaClient {
  const baseUrl = options.baseUrl ?? SODA_BASE_URL;
  const timeoutMs = options.timeoutMs ?? 60_000;
  const maxAttempts = options.maxAttempts ?? 4;
  const doFetch = options.fetch ?? globalThis.fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = options.random ?? Math.random;
  const appToken = options.appToken?.trim() ?? "";

  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "liquor-license-approval-import",
  };
  if (appToken) headers["X-App-Token"] = appToken;

  async function getJson(url: URL, what: string): Promise<unknown> {
    let last = "";
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let res: Response;
      try {
        res = await doFetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      } catch (err) {
        last = failureKind(err);
        if (attempt < maxAttempts) await sleep(backoff(attempt, null));
        continue;
      }
      if (res.status === 200) {
        try {
          return await res.json();
        } catch (err) {
          if (failureKind(err) === "timeout") {
            last = "timeout";
            if (attempt < maxAttempts) await sleep(backoff(attempt, null));
            continue;
          }
          throw new ImportError(`SODA ${what} returned a body that is not JSON`);
        }
      }
      await res.body?.cancel().catch(() => undefined);
      if (!isRetryableStatus(res.status)) throw new ImportError(`SODA ${what} failed: HTTP ${res.status}`);
      last = `HTTP ${res.status}`;
      if (attempt < maxAttempts) await sleep(backoff(attempt, retryAfterMs(res)));
    }
    throw new ImportError(`SODA ${what} failed after ${maxAttempts} attempts (last: ${last})`);
  }

  function backoff(attempt: number, retryAfter: number | null): number {
    if (retryAfter !== null) return retryAfter;
    return BACKOFF_BASE_MS * 2 ** (attempt - 1) + Math.floor(random() * 500);
  }

  return {
    async fetchRowsUpdatedAt(datasetId) {
      const body = await getJson(new URL(`/api/views/${datasetId}.json`, baseUrl), "metadata");
      const seconds = (body as { rowsUpdatedAt?: unknown } | null)?.rowsUpdatedAt;
      if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
        throw new ImportError("SODA metadata has no valid rowsUpdatedAt");
      }
      return new Date(seconds * 1_000);
    },

    async fetchCount(datasetId, where) {
      const url = new URL(`/resource/${datasetId}.json`, baseUrl);
      url.searchParams.set("$select", "count(*)");
      if (where) url.searchParams.set("$where", where);
      const body = await getJson(url, "row count");
      const raw = Array.isArray(body) ? (body[0] as { count?: unknown } | undefined)?.count : undefined;
      const count = Number(raw);
      if (raw === undefined || !Number.isInteger(count) || count < 0) {
        throw new ImportError("SODA row count response is not a whole number");
      }
      return count;
    },

    async fetchPage(datasetId, { select, order, limit, offset, where }) {
      const url = new URL(`/resource/${datasetId}.json`, baseUrl);
      url.searchParams.set("$select", select.join(","));
      if (where) url.searchParams.set("$where", where);
      url.searchParams.set("$order", order);
      url.searchParams.set("$limit", String(limit));
      url.searchParams.set("$offset", String(offset));
      const body = await getJson(url, `page at offset ${offset}`);
      if (!Array.isArray(body)) throw new ImportError(`SODA page at offset ${offset} is not a JSON array`);
      return body;
    },

    async fetchMax(datasetId, field) {
      const url = new URL(`/resource/${datasetId}.json`, baseUrl);
      url.searchParams.set("$select", `max(${field}) AS max_value`);
      const body = await getJson(url, "max value");
      if (!Array.isArray(body)) throw new ImportError("SODA max value response is not a JSON array");
      const raw = (body[0] as { max_value?: unknown } | undefined)?.max_value;
      if (raw === undefined || raw === null) return null;
      if (typeof raw !== "string") throw new ImportError("SODA max value is not a string");
      return raw;
    },
  };
}
