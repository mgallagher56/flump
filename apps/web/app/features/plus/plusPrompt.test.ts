// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import { isPlusRefusal, plusPromptOf, PlusPromptError } from "./plusPrompt";

const refusal = (status: number, code?: string) => {
  const error = new BackendError(status === 403 ? "forbidden" : "client", "/x", status);
  if (code) {
    error.code = code;
  }
  return error;
};

describe("isPlusRefusal", () => {
  it.each([
    [refusal(403, "plus_required"), true],
    [refusal(403, "plan_limit_reached"), true],
    // The same codes on another status are not the Plus refusal.
    [refusal(409, "plus_required"), false],
    [refusal(400, "plan_limit_reached"), false],
    // Another 403 is not about Plus.
    [refusal(403, "forbidden"), false],
    [refusal(403, "terms_not_accepted"), false],
    [refusal(403), false],
    [new Error("plus_required"), false],
    [null, false],
  ])("%#: %s", (error, expected) => {
    expect(isPlusRefusal(error)).toBe(expected);
  });
});

describe("plusPromptOf", () => {
  it.each([
    [{ success: false, plusPrompt: "invoices" }, "invoices"],
    [{ success: true, savedId: "r1", plusPrompt: "receipts" }, "receipts"],
    [{ plusPrompt: "bankSync" }, "bankSync"],
    [{ plusPrompt: "connectAi" }, "connectAi"],
    [{ plusPrompt: "something" }, null],
    [{ plusPrompt: 3 }, null],
    [{ success: false, error: "That did not work." }, null],
    [null, null],
    [undefined, null],
    ["invoices", null],
  ])("%j gives %s", (data, expected) => {
    expect(plusPromptOf(data)).toBe(expected);
  });
});

describe("PlusPromptError", () => {
  it("carries the prompt and its message, and keeps the cause", () => {
    const cause = refusal(403, "plus_required");
    const error = new PlusPromptError("connectAi", { cause });
    expect(error.prompt).toBe("connectAi");
    expect(error.message).toBe("Connecting an AI assistant is part of Flump Plus.");
    expect(error.cause).toBe(cause);
    expect(error.name).toBe("PlusPromptError");
  });
});
