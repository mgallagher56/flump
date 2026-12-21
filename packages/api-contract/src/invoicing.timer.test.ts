import { describe, expect, it } from "vite-plus/test";
import { ACCOUNT_EXPORT_SECTIONS, AccountExportDocument } from "./domains/account-export.js";
import { StartWorkTimerRequest, StopWorkTimerRequest } from "./domains/invoicing.js";

const ENTRY_ID = "123e4567-e89b-12d3-a456-426614174000";

describe("StartWorkTimerRequest", () => {
  it("takes a new task: description and rate, with an optional client and start time", () => {
    expect(StartWorkTimerRequest.safeParse({ description: "Logo", hourlyRate: 36 }).success).toBe(
      true,
    );
    expect(
      StartWorkTimerRequest.safeParse({
        description: "Logo",
        hourlyRate: 36,
        clientName: "Acme",
        startedAt: "2026-12-21T09:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("refuses a new task without a description or without a rate", () => {
    expect(StartWorkTimerRequest.safeParse({ hourlyRate: 36 }).success).toBe(false);
    expect(StartWorkTimerRequest.safeParse({ description: "Logo" }).success).toBe(false);
    expect(StartWorkTimerRequest.safeParse({ description: "   ", hourlyRate: 36 }).success).toBe(
      false,
    );
  });

  it("takes an entry id alone, and refuses one sent with task fields", () => {
    expect(StartWorkTimerRequest.safeParse({ workLogEntryId: ENTRY_ID }).success).toBe(true);
    expect(
      StartWorkTimerRequest.safeParse({ workLogEntryId: ENTRY_ID, description: "Logo" }).success,
    ).toBe(false);
    expect(
      StartWorkTimerRequest.safeParse({ workLogEntryId: ENTRY_ID, hourlyRate: 1 }).success,
    ).toBe(false);
    expect(
      StartWorkTimerRequest.safeParse({ workLogEntryId: ENTRY_ID, clientName: null }).success,
    ).toBe(false);
  });

  it("refuses unknown fields and a start time that is not a date", () => {
    expect(
      StartWorkTimerRequest.safeParse({ description: "Logo", hourlyRate: 36, hours: 1 }).success,
    ).toBe(false);
    expect(
      StartWorkTimerRequest.safeParse({ description: "Logo", hourlyRate: 36, startedAt: "soon" })
        .success,
    ).toBe(false);
  });
});

describe("StopWorkTimerRequest", () => {
  it("takes an empty body or a stop time", () => {
    expect(StopWorkTimerRequest.safeParse({}).success).toBe(true);
    expect(StopWorkTimerRequest.safeParse({ stoppedAt: "2026-12-21T10:00:00.000Z" }).success).toBe(
      true,
    );
    expect(StopWorkTimerRequest.safeParse({ stoppedAt: "later" }).success).toBe(false);
  });
});

describe("account export from an older backend", () => {
  it("an export without workTimers reads as no running timer", () => {
    expect(AccountExportDocument.shape.workTimers.parse(undefined)).toEqual([]);
    expect(Object.keys(ACCOUNT_EXPORT_SECTIONS)).toContain("workTimers");
  });
});
