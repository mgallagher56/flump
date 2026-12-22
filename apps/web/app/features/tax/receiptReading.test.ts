// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import {
  isReceiptConsentRequired,
  isReceiptReadingOn,
  receiptReadingClient,
} from "./receiptReading";

const refusal = (code: BackendError["code"]) => {
  const error = new BackendError("client", "/tax-records/read-receipt", 403);
  error.code = code;
  return error;
};

it("is on only when the flag is known to be on", () => {
  expect(isReceiptReadingOn(["receiptReading"])).toBe(true);
  expect(isReceiptReadingOn(["selfAssessment"])).toBe(false);
  expect(isReceiptReadingOn(null)).toBe(false);
});

it("tells the consent refusal from any other 403", () => {
  expect(isReceiptConsentRequired(refusal("receipt_reading_consent_required"))).toBe(true);
  expect(isReceiptConsentRequired(refusal("ask_consent_required"))).toBe(false);
  expect(isReceiptConsentRequired(new Error("receipt_reading_consent_required"))).toBe(false);
});

describe("receiptReadingClient", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the file's own bytes and type to the proxy, with no idempotency key", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ status: "not_receipt" }));
    vi.stubGlobal("fetch", fetchImpl);
    const file = new File(["receipt"], "till.jpg", { type: "image/jpeg" });
    const signal = new AbortController().signal;
    expect(await receiptReadingClient.read(file, "rental", signal)).toEqual({
      status: "not_receipt",
    });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("/api/tax-records/read-receipt?source=rental");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(file);
    const headers = new Headers(init?.headers);
    expect(headers.get("Content-Type")).toBe("image/jpeg");
    expect(headers.get("Idempotency-Key")).toBeNull();
  });
});
