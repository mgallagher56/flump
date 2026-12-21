import { describe, expect, it } from "vite-plus/test";
import {
  buildStartWorkTimerRequest,
  INVOICING_FIELD_MESSAGES,
  validateStartWorkTimerFields,
  workTimerEntryLabel,
  workTimerSavedLine,
  workTimerStartedAgoLabel,
  workTimerTaskLine,
} from "./page.js";
import type { StartWorkTimerFormInput } from "./page.js";

const NOW = new Date("2026-12-21T10:00:00.000Z");
const NEW_TASK: StartWorkTimerFormInput = {
  entryId: null,
  description: " Website copy ",
  clientName: " Acme ",
  hourlyRateText: "36",
  startedAgoMinutes: 0,
};

describe("buildStartWorkTimerRequest", () => {
  it("sends a new task trimmed, with no start time when started now", () => {
    expect(buildStartWorkTimerRequest(NEW_TASK, NOW)).toEqual({
      description: "Website copy",
      clientName: "Acme",
      hourlyRate: 36,
    });
  });

  it("sends a blank client as null", () => {
    expect(buildStartWorkTimerRequest({ ...NEW_TASK, clientName: "  " }, NOW)).toMatchObject({
      clientName: null,
    });
  });

  it("sends an earlier start as the time that many minutes before now", () => {
    // 10:00 less 15 minutes = 09:45; 10:00 less 60 minutes = 09:00.
    expect(buildStartWorkTimerRequest({ ...NEW_TASK, startedAgoMinutes: 15 }, NOW)).toMatchObject({
      startedAt: "2026-12-21T09:45:00.000Z",
    });
    expect(
      buildStartWorkTimerRequest({ ...NEW_TASK, entryId: "e1", startedAgoMinutes: 60 }, NOW),
    ).toEqual({ workLogEntryId: "e1", startedAt: "2026-12-21T09:00:00.000Z" });
  });

  it("sends an entry's id alone, whatever the task fields hold", () => {
    expect(
      buildStartWorkTimerRequest({ ...NEW_TASK, entryId: "e1", description: "" }, NOW),
    ).toEqual({ workLogEntryId: "e1" });
  });

  it("sends nothing for a new task with no description or a bad rate", () => {
    expect(buildStartWorkTimerRequest({ ...NEW_TASK, description: " " }, NOW)).toBeNull();
    expect(buildStartWorkTimerRequest({ ...NEW_TASK, hourlyRateText: "-1" }, NOW)).toBeNull();
    expect(buildStartWorkTimerRequest({ ...NEW_TASK, hourlyRateText: "1.005" }, NOW)).toBeNull();
  });
});

describe("validateStartWorkTimerFields", () => {
  it("gives the work log's own lines for a new task", () => {
    expect(
      validateStartWorkTimerFields({ ...NEW_TASK, description: "", hourlyRateText: "x" }),
    ).toEqual({
      description: INVOICING_FIELD_MESSAGES.descriptionMissing,
      rate: INVOICING_FIELD_MESSAGES.rate,
    });
    expect(
      validateStartWorkTimerFields({ ...NEW_TASK, clientName: "a".repeat(201) }).clientName,
    ).toBe(INVOICING_FIELD_MESSAGES.clientNameTooLong);
  });

  it("checks nothing when the time goes to an entry", () => {
    expect(
      validateStartWorkTimerFields({
        ...NEW_TASK,
        entryId: "e1",
        description: "",
        hourlyRateText: "",
      }),
    ).toEqual({});
  });
});

describe("timer lines", () => {
  it("names the start choices", () => {
    expect(workTimerStartedAgoLabel(0)).toBe("Now");
    expect(workTimerStartedAgoLabel(15)).toBe("15 minutes ago");
    expect(workTimerStartedAgoLabel(60)).toBe("1 hour ago");
  });

  it("names an entry and a task with or without a client", () => {
    expect(workTimerEntryLabel({ description: "Logo", clientName: "Acme" }, "20 Dec 2026")).toBe(
      "Logo, Acme (20 Dec 2026)",
    );
    expect(workTimerEntryLabel({ description: "Logo", clientName: null }, "20 Dec 2026")).toBe(
      "Logo (20 Dec 2026)",
    );
    expect(workTimerTaskLine({ description: "Logo", clientName: "Acme" })).toBe("Logo for Acme");
    expect(workTimerTaskLine({ description: "Logo", clientName: " " })).toBe("Logo");
  });

  it("says how much was saved, one hour singular", () => {
    expect(workTimerSavedLine(1.25, "Logo")).toBe("Saved 1.25 hours to Logo.");
    expect(workTimerSavedLine(1, "Logo")).toBe("Saved 1.00 hour to Logo.");
  });
});
