import "reflect-metadata";
import { describe, expect, it } from "vite-plus/test";
import {
  FAIL_CLOSED_RATE_LIMIT_CLASSES,
  RATE_LIMIT_CLASS,
  RATE_LIMIT_POLICIES,
  SHARED_RATE_LIMIT_CLASSES,
} from "../../security/rate-limit.decorator";
import { AskController } from "./ask.controller";

describe("AskController", () => {
  it("asks in the askQuestion class: 30 an hour per user, shared, failing open", () => {
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, AskController.prototype.askQuestion)).toBe(
      "askQuestion",
    );
    // One hour is 60 * 60 * 1000 = 3 600 000 ms.
    expect(RATE_LIMIT_POLICIES.askQuestion).toEqual([{ limit: 30, windowMs: 3_600_000 }]);
    expect(SHARED_RATE_LIMIT_CLASSES.has("askQuestion")).toBe(true);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("askQuestion")).toBe(false);
  });

  it("leaves the status read and turning answers off in their method's default class", () => {
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, AskController.prototype.status)).toBeUndefined();
    expect(
      Reflect.getMetadata(RATE_LIMIT_CLASS, AskController.prototype.setConsent),
    ).toBeUndefined();
  });
});
