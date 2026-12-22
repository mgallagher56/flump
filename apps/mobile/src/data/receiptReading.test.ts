import type { ReceiptReadingStatusResponse } from "@flump/api-contract";
import { fail, fakeApi } from "./fakeApi";
import {
  isReceiptConsentRequired,
  receiptReadFailure,
  receiptReadingClientFor,
  receiptReadingFlagOn,
} from "./receiptReading";

const STATUS: ReceiptReadingStatusResponse = { enabled: true, optedIn: false };
const FILE = { uri: "file:///cache/till.jpg", name: "till.jpg", mimeType: "image/jpeg" } as const;
const BYTES = new Blob(["receipt"]);

/** The error a call throws (the fake's `fail` always throws a `BackendError`). */
function thrown(code: () => never): Error {
  try {
    code();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }
  throw new Error("Expected an error");
}

describe("receipt reading data door", () => {
  it("sends the file's own bytes and type on the slow client, with no name and no key", async () => {
    const api = fakeApi({
      "GET /receipt-reading/status": () => STATUS,
      "PUT /me/receipt-reading-consent": () => ({ ...STATUS, optedIn: true }),
    });
    const slow = fakeApi({
      "POST /tax-records/read-receipt?source=rental": () => ({ status: "not_receipt" }),
    });
    const bytesOf = jest.fn(async () => BYTES);
    const client = receiptReadingClientFor(api.client, slow.client, { bytesOf });
    expect(await client.status()).toEqual(STATUS);
    expect((await client.setConsent(true)).optedIn).toBe(true);
    expect(api.calls.map((c) => c.body)).toEqual([undefined, { enabled: true }]);
    expect(await client.read(FILE, "rental", new AbortController().signal)).toEqual({
      status: "not_receipt",
    });
    expect(bytesOf).toHaveBeenCalledWith(FILE.uri);
    expect(slow.calls).toEqual([
      {
        method: "POST",
        path: "/tax-records/read-receipt?source=rental",
        body: undefined,
        upload: { bytes: BYTES, contentType: "image/jpeg" },
      },
    ]);
  });

  it("rejects, never throws, with no client or device", async () => {
    const client = receiptReadingClientFor(null, null, null);
    await expect(client.status()).rejects.toThrow();
    await expect(client.read(FILE, "rental", new AbortController().signal)).rejects.toThrow();
  });

  it("is on only when the flag is known to be on", () => {
    expect(receiptReadingFlagOn(["receiptReading"])).toBe(true);
    expect(receiptReadingFlagOn(["selfAssessment"])).toBe(false);
    expect(receiptReadingFlagOn(null)).toBe(false);
  });

  it("tells the consent refusal from another 403, and words the other failures", () => {
    const refusal = thrown(() => fail("client", 403, "receipt_reading_consent_required"));
    expect(isReceiptConsentRequired(refusal)).toBe(true);
    expect(isReceiptConsentRequired(thrown(() => fail("client", 403, "plus_required")))).toBe(
      false,
    );
    expect(receiptReadFailure(thrown(() => fail("client", 429)))).toBe(
      "No more receipts can be read just now. Try again in an hour.",
    );
    expect(receiptReadFailure(thrown(() => fail("unauthorised", 401)))).toBe(
      "Your session has ended. Sign in again to read a receipt.",
    );
    expect(receiptReadFailure(new Error("lost"))).toBe("We could not get an answer. Try again.");
  });
});
