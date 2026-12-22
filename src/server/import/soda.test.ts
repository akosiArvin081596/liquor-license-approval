import { describe, expect, it } from "vitest";

import { createSodaClient, type SodaOptions } from "./soda";

// No network: every response comes from a fake fetch. All data is made up.

type Call = { url: URL; headers: Record<string, string> };
type Reply = Response | Error | "hang";

function fakeFetch(replies: Reply[]) {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: new URL(String(input)), headers: { ...(init?.headers as Record<string, string>) } });
    const reply = replies.shift();
    if (reply === undefined) throw new Error("no reply queued");
    if (reply === "hang") {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    }
    if (reply instanceof Error) throw reply;
    return reply;
  }) as typeof fetch;
  return { impl, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

function client(replies: Reply[], options: SodaOptions = {}) {
  const fake = fakeFetch(replies);
  const sleeps: number[] = [];
  const soda = createSodaClient({
    fetch: fake.impl,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0,
    ...options,
  });
  return { soda, calls: fake.calls, sleeps };
}

const query = { select: ["license_id", "owner"], order: "license_id", limit: 2, offset: 0 };

describe("SODA client", () => {
  it("pages with $select, $order, $limit and $offset", async () => {
    const { soda, calls } = client([json([{}, {}]), json([{}, {}]), json([{}])]);
    for (const offset of [0, 2, 4]) await soda.fetchPage("abcd-1234", { ...query, offset });
    expect(calls.map((c) => c.url.pathname)).toEqual(Array(3).fill("/resource/abcd-1234.json"));
    expect(calls.map((c) => c.url.searchParams.get("$offset"))).toEqual(["0", "2", "4"]);
    expect(calls[0].url.searchParams.get("$select")).toBe("license_id,owner");
    expect(calls[0].url.searchParams.get("$order")).toBe("license_id");
    expect(calls[0].url.searchParams.get("$limit")).toBe("2");
  });

  it("sends X-App-Token only when a token is set", async () => {
    const withToken = client([json([])], { appToken: "made-up-token" });
    await withToken.soda.fetchPage("abcd-1234", query);
    expect(withToken.calls[0].headers["X-App-Token"]).toBe("made-up-token");

    for (const appToken of [undefined, "", "   "]) {
      const without = client([json([])], { appToken });
      await without.soda.fetchPage("abcd-1234", query);
      expect(Object.keys(without.calls[0].headers)).not.toContain("X-App-Token");
    }
  });

  it("retries a timeout, then fails loud", async () => {
    const { soda, calls } = client(["hang", "hang", "hang", "hang"], { timeoutMs: 10 });
    await expect(soda.fetchPage("abcd-1234", query)).rejects.toThrow(
      "SODA page at offset 0 failed after 4 attempts (last: timeout)",
    );
    expect(calls).toHaveLength(4);
  });

  it("recovers from a timeout on a later attempt", async () => {
    const { soda } = client(["hang", json([{ license_id: "1" }])], { timeoutMs: 10 });
    await expect(soda.fetchPage("abcd-1234", query)).resolves.toHaveLength(1);
  });

  it("waits for Retry-After on 429, then succeeds", async () => {
    const { soda, sleeps } = client([json({}, 429, { "retry-after": "3" }), json([{}])]);
    await expect(soda.fetchPage("abcd-1234", query)).resolves.toHaveLength(1);
    expect(sleeps).toEqual([3_000]);
  });

  it("backs off on 500 and fails after four attempts", async () => {
    const { soda, calls, sleeps } = client([json({}, 500), json({}, 500), json({}, 500), json({}, 500)]);
    await expect(soda.fetchPage("abcd-1234", { ...query, offset: 20 })).rejects.toThrow(
      "SODA page at offset 20 failed after 4 attempts (last: HTTP 500)",
    );
    expect(calls).toHaveLength(4);
    expect(sleeps).toEqual([2_000, 4_000, 8_000]);
  });

  it("retries a network error", async () => {
    const { soda } = client([new TypeError("fetch failed"), json([])]);
    await expect(soda.fetchPage("abcd-1234", query)).resolves.toEqual([]);
  });

  it("does not retry a 400", async () => {
    const { soda, calls } = client([json({ message: "no such column: Sample Owner" }, 400)]);
    const error = await soda.fetchPage("abcd-1234", query).catch((e: Error) => e);
    expect(String(error)).toContain("HTTP 400");
    expect(String(error)).not.toContain("Sample Owner");
    expect(calls).toHaveLength(1);
  });

  it("fails on a body that is not JSON, without quoting it", async () => {
    const { soda } = client([new Response("<html>Example Owner 7</html>", { status: 200 })]);
    const error = await soda.fetchPage("abcd-1234", query).catch((e: Error) => e);
    expect(String(error)).toContain("not JSON");
    expect(String(error)).not.toContain("Example Owner");
  });

  it("fails when a page is not an array", async () => {
    const { soda } = client([json({ error: true })]);
    await expect(soda.fetchPage("abcd-1234", query)).rejects.toThrow("not a JSON array");
  });

  it("reads the row count and rowsUpdatedAt", async () => {
    const { soda, calls } = client([json([{ count: "812" }]), json({ rowsUpdatedAt: 1_798_000_000 })]);
    expect(await soda.fetchCount("abcd-1234")).toBe(812);
    expect(calls[0].url.searchParams.get("$select")).toBe("count(*)");
    expect(await soda.fetchRowsUpdatedAt("abcd-1234")).toEqual(new Date(1_798_000_000_000));
    expect(calls[1].url.pathname).toBe("/api/views/abcd-1234.json");
  });

  it("sends $where on a page and a count only when one is given", async () => {
    const { soda, calls } = client([json([]), json([{ count: "3" }]), json([]), json([{ count: "9" }])]);
    const where = "obligation_end_date_yyyymmdd > '2026-07-31'";
    await soda.fetchPage("abcd-1234", { ...query, where });
    expect(await soda.fetchCount("abcd-1234", where)).toBe(3);
    await soda.fetchPage("abcd-1234", query);
    await soda.fetchCount("abcd-1234");
    expect(calls.map((c) => c.url.searchParams.get("$where"))).toEqual([where, where, null, null]);
  });

  it("reads a field's max value, or null when the dataset is empty", async () => {
    const { soda, calls } = client([json([{ max_value: "2026-12-31T00:00:00.000" }]), json([{}])]);
    expect(await soda.fetchMax("abcd-1234", "obligation_end_date_yyyymmdd")).toBe("2026-12-31T00:00:00.000");
    expect(calls[0].url.searchParams.get("$select")).toBe("max(obligation_end_date_yyyymmdd) AS max_value");
    expect(await soda.fetchMax("abcd-1234", "obligation_end_date_yyyymmdd")).toBeNull();
  });

  it("rejects a malformed count or metadata", async () => {
    await expect(client([json([{ count: "many" }])]).soda.fetchCount("abcd-1234")).rejects.toThrow("whole number");
    await expect(client([json({})]).soda.fetchRowsUpdatedAt("abcd-1234")).rejects.toThrow("rowsUpdatedAt");
  });
});
