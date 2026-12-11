import "reflect-metadata";
import type { CreateFeedbackRequest } from "@flump/api-contract";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import type { Response } from "express";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthenticatedRequest } from "../auth/authenticated-request";
import { BetaAdminGuard } from "../beta/beta-admin.guard";
import {
  FAIL_CLOSED_RATE_LIMIT_CLASSES,
  RATE_LIMIT_CLASS,
  RATE_LIMIT_POLICIES,
  SHARED_RATE_LIMIT_CLASSES,
} from "../security/rate-limit.decorator";
import { FeedbackAdminController } from "./feedback-admin.controller";
import { FeedbackController } from "./feedback.controller";
import type { FeedbackService } from "./feedback.service";

describe("FeedbackController", () => {
  it("sends in the strict feedbackSubmit class: five an hour per user, shared, failing open", () => {
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, FeedbackController.prototype.create)).toBe(
      "feedbackSubmit",
    );
    // One hour is 60 * 60 * 1000 = 3 600 000 ms.
    expect(RATE_LIMIT_POLICIES.feedbackSubmit).toEqual([{ limit: 5, windowMs: 3_600_000 }]);
    expect(SHARED_RATE_LIMIT_CLASSES.has("feedbackSubmit")).toBe(true);
    expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("feedbackSubmit")).toBe(false);
  });

  it("needs a signed-in caller, and sends as the caller only", async () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, FeedbackController)).toEqual([AuthGuard]);
    const create = vi.fn(async () => ({ id: "x" }));
    const service: FeedbackService = Object.assign(Object.create(null), { create });
    const controller = new FeedbackController(service);
    const body: CreateFeedbackRequest = {
      kind: "idea",
      message: "m",
      source: "s",
      appVersion: "1",
      platform: "web",
    };
    const req: AuthenticatedRequest = Object.assign(Object.create(null), {
      user: { id: "user_me" },
    });
    await controller.create(req, body);
    expect(create).toHaveBeenCalledWith("user_me", body);
  });
});

describe("FeedbackAdminController", () => {
  it("is behind the AuthGuard and then the beta admin gate", () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, FeedbackAdminController)).toEqual([
      AuthGuard,
      BetaAdminGuard,
    ]);
  });

  it("passes the If-Match version through and answers with the new ETag", async () => {
    const update = vi.fn(async () => ({ updatedAt: "2026-12-11T10:30:00.000Z" }));
    const service: FeedbackService = Object.assign(Object.create(null), { update });
    const controller = new FeedbackAdminController(service);
    const setHeader = vi.fn();
    const res: Response = Object.assign(Object.create(null), { setHeader });
    await controller.update("id-1", { status: "accepted" }, '"2026-12-11T10:00:00.000Z"', res);
    expect(update).toHaveBeenCalledWith(
      "id-1",
      { status: "accepted" },
      new Date("2026-12-11T10:00:00.000Z"),
    );
    expect(setHeader).toHaveBeenCalledWith("ETag", '"2026-12-11T10:30:00.000Z"');

    await controller.update("id-1", { status: "new" }, undefined, res);
    expect(update).toHaveBeenLastCalledWith("id-1", { status: "new" }, undefined);
  });
});
