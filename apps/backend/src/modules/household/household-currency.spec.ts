import { HttpException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { readWithHouseholdRates } from "./household-currency";

// 00:30 on 1 July in London, still 30 June in UTC.
const now = new Date("2026-06-30T23:30:00.000Z");

const answering = (answer: Awaited<ReturnType<ExchangeRatesService["ratesFor"]>>) => ({
  ratesFor: vi.fn<ExchangeRatesService["ratesFor"]>().mockResolvedValue(answer),
});

/** Amounts kept in these currencies, read as each answer in turn, the last one repeated. */
const reading = (viewerCurrency: string, ...reads: Array<Array<string>>) => {
  const read = vi.fn(async () => {
    const kept = reads[Math.min(read.mock.calls.length, reads.length) - 1] ?? [];
    return { kept, viewerCurrency };
  });
  return read;
};

const refusal = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.then(
    () => null,
    (error: unknown) => error,
  );
  return error instanceof HttpException ? error.getResponse() : error;
};

describe("readWithHouseholdRates", () => {
  it("asks for no rate when every amount is in the viewer's currency", async () => {
    const source = answering({ day: "2026-07-01", rates: { EUR: 1 } });
    expect(await readWithHouseholdRates(source, reading("GBP", ["GBP", "GBP"]), now)).toEqual({
      found: { kept: ["GBP", "GBP"], viewerCurrency: "GBP" },
      rates: { currency: "GBP", perUnit: new Map() },
      conversion: null,
    });
    expect(source.ratesFor).not.toHaveBeenCalled();
  });

  it("asks for today in London only, and says the day the rates are for", async () => {
    // One euro is 80p and $1.20, so one dollar is 0.8 / 1.2 = 66.6667p.
    const source = answering({ day: "2026-06-29", rates: { EUR: 1, GBP: 0.8, USD: 1.2 } });
    const { rates, conversion } = await readWithHouseholdRates(
      source,
      reading("GBP", ["USD", "GBP", "EUR", "USD"]),
      now,
    );
    expect(source.ratesFor.mock.calls).toEqual([["2026-07-01", now]]);
    expect([...rates.perUnit]).toEqual([
      ["EUR", 0.8],
      ["USD", 0.666667],
    ]);
    expect(conversion).toEqual({
      currency: "GBP",
      rateDate: "2026-06-29",
      rates: [
        { currency: "EUR", rate: 0.8 },
        { currency: "USD", rate: 0.666667 },
      ],
    });
  });

  it.each([
    ["there are no recent rates", { day: null, rates: null }],
    ["one currency has none", { day: "2026-07-01", rates: { EUR: 1, GBP: 0.8 } }],
  ])("refuses the whole answer when %s", async (_name, answer) => {
    const refused = await refusal(
      readWithHouseholdRates(answering(answer), reading("GBP", ["EUR", "USD"]), now),
    );
    expect(refused).toMatchObject({ statusCode: 503, error: "household_rates_unavailable" });
  });

  it("reads again after asking for rates, so a share stopped meanwhile is not in the answer", async () => {
    const source = answering({ day: "2026-07-01", rates: { EUR: 1, GBP: 0.8 } });
    const answer = await readWithHouseholdRates(source, reading("GBP", ["EUR", "GBP"], []), now);
    expect(answer.found.kept).toEqual([]);
    expect(answer.conversion).toBeNull();
  });
});
