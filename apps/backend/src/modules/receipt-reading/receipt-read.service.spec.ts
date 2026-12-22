import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  RATE_LIMIT_CLASS,
  RATE_LIMIT_POLICIES,
  SHARED_RATE_LIMIT_CLASSES,
} from "../../security/rate-limit.decorator";
import { ReceiptReadNotBilledError } from "./receipt-read.client";
import type { ReceiptReadCall, ReceiptReadClient } from "./receipt-read.client";
import { ReceiptReadController } from "./receipt-read.controller";
import { RECEIPT_READS_A_DAY, ReceiptReadService } from "./receipt-read.service";
import type { ReceiptReadStorage, ReceiptReservation } from "./receipt-read.store";

const PERSON = "user_a";
// 12:30 a.m. on 1 July in London (BST), still 30 June in UTC.
const NOW = new Date("2026-06-30T23:30:00.000Z");
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const UPLOAD = { query: { source: "self-employed" }, body: JPEG, contentType: "image/jpeg" };
const ANSWER = {
  is_receipt: true,
  merchant: "Bell Hardware",
  date: "2026-07-01",
  total: "29.74",
  currency: "GBP",
  category: "office_costs",
};
const answered = (answer: unknown): ReceiptReadCall => ({
  outcome: "answered",
  answer,
  costMicroUsd: 700,
});

/** Haiku's worst case: (30,000 x 0.1 + 2,048 x 0.5) x 1.1 = 4,024 x 1.1 = 4,426.4, rounded up. */
const HOLD = 4427;

function setup(over: { off?: ReadonlyArray<string>; optedIn?: boolean; noKey?: boolean } = {}) {
  const store = {
    isOptedIn: vi.fn<ReceiptReadStorage["isOptedIn"]>().mockResolvedValue(over.optedIn ?? true),
    setOptedIn: vi.fn<ReceiptReadStorage["setOptedIn"]>().mockResolvedValue(),
    reserve: vi
      .fn<ReceiptReadStorage["reserve"]>()
      .mockResolvedValue({ kind: "reserved", id: "row" }),
    finish: vi.fn<ReceiptReadStorage["finish"]>().mockResolvedValue(),
  };
  const read = vi.fn<ReceiptReadClient["read"]>().mockResolvedValue(answered(ANSWER));
  const service = new ReceiptReadService(
    store,
    { current: () => (over.noKey ? null : { read }) },
    { isEnabled: (key) => Promise.resolve(!(over.off ?? []).includes(key)) },
  );
  return { store, read, service };
}

describe("ReceiptReadService", () => {
  const logged: Array<string> = [];
  beforeEach(() => {
    logged.length = 0;
    const keep = (line: unknown) => void logged.push(String(line));
    vi.spyOn(Logger.prototype, "log").mockImplementation(keep);
    vi.spyOn(Logger.prototype, "warn").mockImplementation(keep);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("reads the file and logs only the cost and outcome", async () => {
    const { service, store, read } = setup();
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({
      status: "read",
      reading: {
        merchant: "Bell Hardware",
        // Today in London, though still 30 June in UTC: not a date in the future.
        date: "2026-07-01",
        amount: 29.74,
        currency: "GBP",
        category: "office_costs",
      },
    });
    expect(read).toHaveBeenCalledWith(
      "claude-haiku-5-5",
      { bytes: JPEG, mimeType: "image/jpeg", source: "self-employed" },
      expect.any(Function),
    );
    // Midnight in London on 1 July, one dollar a day across everyone.
    expect(store.reserve).toHaveBeenCalledWith(PERSON, new Date("2026-06-30T23:00:00.000Z"), {
      daily: RECEIPT_READS_A_DAY,
      atOnce: 3,
      spendMicroUsd: 1_000_000,
      holdMicroUsd: HOLD,
    });
    expect(store.finish).toHaveBeenCalledWith("row", "read", 700);
    expect(logged).toEqual([]);
  });

  it("says when the file is not a receipt", async () => {
    const { service, store, read } = setup();
    read.mockResolvedValue(answered({ ...ANSWER, is_receipt: false }));
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "not_receipt" });
    expect(store.finish).toHaveBeenCalledWith("row", "not_receipt", 700);
  });

  it.each([
    ["refused", "error"],
    ["max_tokens", "error"],
    ["unparsable", "error"],
    ["too_long", "too_long"],
  ] as const)("a call that ended %s is unread: %s, at its cost", async (outcome, reason) => {
    const { service, store, read } = setup();
    read.mockResolvedValue({ outcome, answer: null, costMicroUsd: 12 });
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason });
    expect(store.finish).toHaveBeenCalledWith("row", "failed", 12);
  });

  it("an answer of the wrong shape is unread, and its text is not logged", async () => {
    const { service, read } = setup();
    read.mockResolvedValue(answered({ total: "secret shop" }));
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason: "error" });
    expect(logged).toEqual(["receipt not read: answered"]);
  });

  it("asks for the opt-in again when the client checks before sending a PDF on", async () => {
    const { service, store, read } = setup();
    store.isOptedIn.mockResolvedValueOnce(true).mockResolvedValue(false);
    read.mockImplementation(async (_model, _file, isStillAllowed) => {
      expect(await isStillAllowed()).toBe(false);
      return { outcome: "withdrawn", answer: null, costMicroUsd: 0 };
    });
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason: "error" });
    expect(store.isOptedIn).toHaveBeenLastCalledWith(PERSON);
    expect(store.finish).toHaveBeenCalledWith("row", "failed", 0);
  });

  it("an unbilled failure costs nothing; any other keeps its hold and its message stays out of the log", async () => {
    const { service, store, read } = setup();
    for (const reason of ["busy", "error"] as const) {
      read.mockRejectedValueOnce(new ReceiptReadNotBilledError(reason));
      expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason });
      expect(store.finish).toHaveBeenLastCalledWith("row", "failed", 0);
    }
    read.mockRejectedValueOnce(new TypeError("secret shop"));
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason: "error" });
    expect(store.finish).toHaveBeenLastCalledWith("row", "failed", HOLD);
    expect(logged.join()).not.toContain("secret");
  });

  it("still gives the reading when the log cannot be written", async () => {
    const { service, store } = setup();
    store.finish.mockRejectedValue(new Error("down"));
    expect(await service.read(PERSON, UPLOAD, NOW)).toMatchObject({ status: "read" });
  });

  it.each([
    [{ kind: "daily_limit" }, "limit"],
    [{ kind: "too_many_at_once" }, "busy"],
    [{ kind: "spend_cap" }, "busy"],
  ] as const satisfies ReadonlyArray<readonly [ReceiptReservation, string]>)(
    "sends nothing when the reservation is refused: %o",
    async (refusal, reason) => {
      const { service, store, read } = setup();
      store.reserve.mockResolvedValue(refusal);
      expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason });
      expect(read).not.toHaveBeenCalled();
    },
  );

  it("takes the spend cap from the environment, nought included", async () => {
    vi.stubEnv("RECEIPT_READING_DAILY_SPEND_CAP_USD", "0");
    const { service, store } = setup();
    await service.read(PERSON, UPLOAD, NOW);
    expect(store.reserve.mock.calls[0]?.[2]).toMatchObject({ spendMicroUsd: 0 });
  });

  it.each([
    ["the area is off", { off: ["receiptReading"] }, UPLOAD, 404],
    ["Self Assessment is off", { off: ["selfAssessment"] }, UPLOAD, 404],
    ["the person has not opted in", { optedIn: false }, UPLOAD, 403],
    ["the source has no receipts", {}, { ...UPLOAD, query: { source: "paye" } }, 400],
    ["the file is not the type it says", {}, { ...UPLOAD, contentType: "image/png" }, 415],
    ["the body is not a file", {}, { ...UPLOAD, body: { a: 1 } }, 400],
  ])("refuses, and holds and sends nothing, when %s", async (_why, over, upload, status) => {
    const { service, store, read } = setup(over);
    await expect(service.read(PERSON, upload, NOW)).rejects.toMatchObject({ status });
    expect(store.reserve).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it("is unread, at no cost, when the key has gone", async () => {
    const { service, store } = setup({ noKey: true });
    expect(await service.read(PERSON, UPLOAD, NOW)).toEqual({ status: "unread", reason: "error" });
    expect(store.reserve).not.toHaveBeenCalled();
  });

  it("turns on only while the area is on, and off always", async () => {
    const { service, store } = setup({ off: ["receiptReading"], optedIn: false });
    await expect(service.setConsent(PERSON, { enabled: true })).rejects.toMatchObject({
      status: 404,
    });
    expect(store.setOptedIn).not.toHaveBeenCalled();
    expect(await service.setConsent(PERSON, { enabled: false })).toEqual({
      enabled: false,
      optedIn: false,
    });
    expect(store.setOptedIn).toHaveBeenCalledWith(PERSON, false);
    await setup().service.setConsent(PERSON, { enabled: true });
    await expect(service.setConsent(PERSON, { enabled: "yes" })).rejects.toMatchObject({
      status: 400,
    });
  });
});

it("a receipt is sent in its own shared rate limit class", () => {
  expect(Reflect.getMetadata(RATE_LIMIT_CLASS, ReceiptReadController.prototype.read)).toBe(
    "receiptScan",
  );
  // One hour is 60 * 60 * 1000 = 3 600 000 ms.
  expect(RATE_LIMIT_POLICIES.receiptScan).toEqual([{ limit: 40, windowMs: 3_600_000 }]);
  expect(SHARED_RATE_LIMIT_CLASSES.has("receiptScan")).toBe(true);
});
