import { EXCHANGE_RATE_CURRENCIES } from "@flump/api-contract";
import { describe, expect, it, vi } from "vite-plus/test";
import { FrankfurterClient, MAX_BYTES, RatesSourceError } from "./frankfurter.client";

const row = (quote: string, rate: number, more: object = {}) => ({
  date: "2026-12-18",
  base: "EUR",
  quote,
  rate,
  ...more,
});
const answering = (body: unknown, status = 200) =>
  vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));

describe("FrankfurterClient", () => {
  it("asks for a day's rates and sends nothing else", async () => {
    const fetchFn = answering([row("GBP", 0.8623), row("USD", 1.089)]);
    await expect(new FrankfurterClient(fetchFn).ratesOn("2026-12-18")).resolves.toEqual({
      EUR: 1,
      GBP: 0.8623,
      USD: 1.089,
    });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const sent = new URL(url ?? "");
    expect(sent.origin + sent.pathname).toBe("https://api.frankfurter.dev/v2/rates");
    expect(Object.fromEntries(sent.searchParams)).toEqual({
      date: "2026-12-18",
      base: "EUR",
      // The euro is what the others are measured in.
      quotes: EXCHANGE_RATE_CURRENCIES.filter((code) => code !== "EUR").join(","),
    });
    expect(init?.headers).toEqual({ Accept: "application/json" });
    expect(init?.body).toBeUndefined();
    expect(init?.redirect).toBe("error");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("keeps only the currencies Flump offers, and drops what else comes with a row", async () => {
    const fetchFn = answering([row("GBP", 0.8623, { providers: [] }), row("XAU", 0.0004)]);
    await expect(new FrankfurterClient(fetchFn).ratesOn("2026-12-18")).resolves.toEqual({
      EUR: 1,
      GBP: 0.8623,
    });
  });

  it("would take a rate dated up to a week before the day, and none from another time", async () => {
    const fetchFn = answering([
      row("GBP", 0.86, { date: "2026-12-11" }),
      row("USD", 1.08, { date: "2026-12-10" }),
      row("CHF", 0.93, { date: "2026-12-19" }),
    ]);
    await expect(new FrankfurterClient(fetchFn).ratesOn("2026-12-18")).resolves.toEqual({
      EUR: 1,
      GBP: 0.86,
    });
    const old = answering([row("GBP", 0.9, { date: "2019-01-04" })]);
    await expect(new FrankfurterClient(old).ratesOn("2026-12-18")).rejects.toThrow(
      new RatesSourceError("no rates for the day"),
    );
  });

  it("stops reading an answer that is far too long", async () => {
    const fetchFn = answering([row("GBP", 0.86, { more: "x".repeat(MAX_BYTES) })]);
    await expect(new FrankfurterClient(fetchFn).ratesOn("2026-12-18")).rejects.toThrow(
      new RatesSourceError("answer too long"),
    );
  });

  it.each([
    ["no rates", []],
    ["no date", [row("GBP", 0.8, { date: undefined })]],
    ["a rate of zero", [row("GBP", 0)]],
    ["another base", [row("GBP", 0.8, { base: "USD" })]],
    ["the old shape", { base: "EUR", rates: { GBP: 0.8 } }],
  ])("refuses an answer with %s", async (_name, body) => {
    await expect(new FrankfurterClient(answering(body)).ratesOn("2026-12-18")).rejects.toThrow(
      new RatesSourceError("unexpected answer"),
    );
  });

  it("says only the status when it is refused, and only that there was no answer when there is none", async () => {
    await expect(
      new FrankfurterClient(answering({ message: "slow down" }, 429)).ratesOn("2026-12-18"),
    ).rejects.toThrow(new RatesSourceError("status 429"));
    const down = vi.fn().mockRejectedValue(new Error("getaddrinfo ENOTFOUND"));
    await expect(new FrankfurterClient(down).ratesOn("2026-12-18")).rejects.toThrow(
      new RatesSourceError("no answer"),
    );
  });
});
