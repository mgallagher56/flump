import { describe, expect, it } from "vite-plus/test";
import {
  ACCOUNT_FORM,
  DELETE_ACCOUNT,
  FIELD_ERRORS,
  QUICK_BALANCE,
  saveFailedMessage,
} from "./accountForms.js";

const SERVER_FAILURE = "That did not work because of a problem on our side. Try again in a moment.";

describe("the account forms' words", () => {
  it.each([
    ["unavailable", "We could not reach Flump. Check your connection and try again."],
    ["server", SERVER_FAILURE],
    ["bad-response", SERVER_FAILURE],
    ["not-found", "We could not find that. It may have been deleted."],
    ["forbidden", "Your account does not have permission to do that."],
    ["not-invited", "This account has not been invited to the Flump beta yet."],
    [
      "rate-limited",
      "You have tried this a few times in a short while. Wait a little, then try again.",
    ],
    ["client", "We could not save that. Check the details and try again."],
    ["unauthorised", "Your session has ended. Sign in again."],
  ])("a failed save (%s) says why", (kind, words) => {
    expect(saveFailedMessage(kind)).toBe(words);
  });

  it("a kind this version does not know reads as a server failure", () => {
    expect(saveFailedMessage("something-new")).toBe(SERVER_FAILURE);
  });

  it("the delete question and its button name the account", () => {
    expect(DELETE_ACCOUNT.title("Holiday fund")).toBe("Delete Holiday fund?");
    expect(DELETE_ACCOUNT.confirm("Holiday fund")).toBe("Delete Holiday fund");
  });

  it("the sentences with an amount in them are written in the person's currency", () => {
    expect(ACCOUNT_FORM.creditLimitHint).toBe(
      "Your card or overdraft limit, even if the balance is £0.",
    );
    expect(QUICK_BALANCE.owedBelowZero).toBe("Enter an amount owed of £0 or more.");
    expect(FIELD_ERRORS.amount).toBe("Enter an amount in pounds, such as 250 or 250.50.");
    expect(FIELD_ERRORS.tooLarge).toBe("Enter an amount below £10,000,000,000.");
    expect(FIELD_ERRORS.owedBelowZero).toBe(
      "An amount owed cannot be below £0. Enter it without a minus sign.",
    );
    expect(FIELD_ERRORS.belowZero).toBe(
      "This amount cannot be below £0. Enter it without a minus sign.",
    );
  });

  it("names ISAs in the held in one name line in the UK only", () => {
    expect(ACCOUNT_FORM.becomesSole(true)).toBe(
      "An ISA or pension is held in one name, so this account will be saved as sole.",
    );
    expect(ACCOUNT_FORM.becomesSole(false)).toBe(
      "A pension is held in one name, so this account will be saved as sole.",
    );
  });
});
