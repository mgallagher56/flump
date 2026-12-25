import { FEATURE_KEYS } from "@flump/api-contract";
import {
  BadRequestException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { FLUMP_SWITCHES } from "../product/feature-flags";
import { caught } from "../testing/caught";
import { FeatureAdminService } from "./feature-admin.service";
import { FeatureStatesService } from "./feature-states.service";

const REVIEW_ID = "7b0c3f8e-2a4d-4c55-9a51-0d6f3c1e2b10";
const SAVED_AT = new Date("2026-12-10T09:15:00.123Z");

/** 23:30 UTC on 16 December 2026. London is on GMT in December, so the UK date is the 16th. */
const NOW = new Date("2026-12-16T23:30:00.000Z");

class TestService extends FeatureAdminService {
  protected override now(): Date {
    return NOW;
  }
}

const BASE_REVIEW_ROW = {
  id: REVIEW_ID,
  feature_key: "budget",
  step: "copy",
  checked_by: "Sam",
  checked_on: "2026-12-03",
  link: "https://github.com/acme/flump/pull/12",
  note: null,
  created_at: new Date("2026-12-03T10:00:00.000Z"),
};

const reviewRow = (over: Partial<Record<keyof typeof BASE_REVIEW_ROW, string>> = {}) => ({
  ...BASE_REVIEW_ROW,
  ...over,
});

/** A DataSource that never connects, whose `query` answers by the SQL it is given. */
function serviceWith(answer: (sql: string) => Promise<Array<unknown>>) {
  const dataSource = new DataSource({ type: "postgres" });
  const query = vi.fn(async (sql: string, _params?: unknown) => answer(sql));
  vi.spyOn(dataSource, "query").mockImplementation(query);
  const states = new FeatureStatesService(dataSource, FLUMP_SWITCHES);
  const forget = vi.spyOn(states, "forget");
  return { service: new TestService(dataSource, states, FLUMP_SWITCHES), query, forget };
}

const validReview = {
  step: "copy",
  checkedBy: "  Sam  ",
  checkedOn: "2026-12-16",
  link: "https://github.com/acme/flump/pull/12",
  note: "",
};

describe("FeatureAdminService", () => {
  describe("list", () => {
    it("lists every area in FEATURE_KEYS order with its state, default, saved time and reviews", async () => {
      const { service } = serviceWith(async (sql) => {
        if (sql.includes('FROM "feature_states"')) {
          return [
            { key: "budget", state: "testers", updated_at: SAVED_AT },
            { key: "retiredArea", state: "off", updated_at: SAVED_AT },
          ];
        }
        return [reviewRow(), reviewRow({ id: "x", feature_key: "retiredArea" })];
      });

      const { features } = await service.list();

      expect(features.map((f) => f.key)).toEqual([...FEATURE_KEYS]);
      expect(features.find((f) => f.key === "budget")).toEqual({
        key: "budget",
        state: "testers",
        defaultState: "on",
        saved: true,
        updatedAt: "2026-12-10T09:15:00.123Z",
        reviews: [
          {
            id: REVIEW_ID,
            step: "copy",
            checkedBy: "Sam",
            checkedOn: "2026-12-03",
            link: "https://github.com/acme/flump/pull/12",
            note: null,
            createdAt: "2026-12-03T10:00:00.000Z",
          },
        ],
      });
      expect(features.find((f) => f.key === "pay")).toEqual({
        key: "pay",
        state: "on",
        defaultState: "on",
        saved: false,
        updatedAt: null,
        reviews: [],
      });
    });
  });

  describe("setState", () => {
    it("saves a first state with updated_at now and drops this instance's cached read", async () => {
      const { service, query, forget } = serviceWith(async (sql) =>
        sql.includes('INSERT INTO "feature_states"')
          ? [{ key: "budget", state: "off", updated_at: SAVED_AT }]
          : [reviewRow()],
      );

      const feature = await service.setState("budget", { state: "off" }, undefined);

      const [sql, params] = query.mock.calls[0] ?? [];
      expect(sql).toContain('ON CONFLICT ("key") DO NOTHING');
      expect(params).toEqual(["budget", "off"]);
      expect(forget).toHaveBeenCalledTimes(1);
      expect(feature).toMatchObject({
        key: "budget",
        state: "off",
        saved: true,
        updatedAt: "2026-12-10T09:15:00.123Z",
      });
      expect(feature.reviews.map((r) => r.id)).toEqual([REVIEW_ID]);
    });

    it("without If-Match on an area already saved (a second first save, a stale page): 412", async () => {
      const { service, forget } = serviceWith(async () => []);
      await expect(service.setState("budget", { state: "on" }, undefined)).rejects.toMatchObject({
        status: 412,
      });
      expect(forget).not.toHaveBeenCalled();
    });

    it("moves an area up with no review records: the gate is advisory", async () => {
      const { service, forget } = serviceWith(async (sql) =>
        sql.includes('INSERT INTO "feature_states"')
          ? [{ key: "household", state: "on", updated_at: SAVED_AT }]
          : [],
      );
      expect((await service.setState("household", { state: "on" }, undefined)).state).toBe("on");
      expect(forget).toHaveBeenCalledTimes(1);
    });

    it("with If-Match updates only that version, and answers 412 when it is stale", async () => {
      const { service, query, forget } = serviceWith(async (sql) =>
        sql.startsWith("UPDATE") ? [[], 0] : [],
      );

      await caught(
        service.setState("budget", { state: "on" }, SAVED_AT),
        PreconditionFailedException,
      );

      const [sql, params] = query.mock.calls[0] ?? [];
      expect(sql).toContain(`date_trunc('milliseconds', "updated_at") = CAST($3 AS timestamptz)`);
      expect(params).toEqual(["budget", "on", "2026-12-10T09:15:00.123Z"]);
      expect(forget).not.toHaveBeenCalled();
    });

    it("with a matching If-Match saves the state", async () => {
      const { service, forget } = serviceWith(async (sql) =>
        sql.startsWith("UPDATE") ? [[{ key: "budget", state: "on", updated_at: SAVED_AT }], 1] : [],
      );
      expect((await service.setState("budget", { state: "on" }, SAVED_AT)).state).toBe("on");
      expect(forget).toHaveBeenCalledTimes(1);
    });

    it("answers 404 for an unknown area, before reading the body or the database", async () => {
      const { service, query } = serviceWith(async () => []);
      await caught(service.setState("retiredArea", { state: "on" }, undefined), NotFoundException);
      expect(query).not.toHaveBeenCalled();
    });

    it("refuses a state outside off, testers and on", async () => {
      const { service, query } = serviceWith(async () => []);
      const failure = await caught(
        service.setState("budget", { state: "everyone" }, undefined),
        BadRequestException,
      );
      expect(failure.getResponse()).toMatchObject({ code: "validation_failed" });
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe("addReview", () => {
    it("stores the trimmed name, the date, the link and an empty note as none", async () => {
      const { service, query } = serviceWith(async () => [reviewRow({ checked_on: "2026-12-16" })]);

      const review = await service.addReview("budget", validReview);

      const [sql, params] = query.mock.calls[0] ?? [];
      expect(sql).toContain('INSERT INTO "feature_reviews"');
      expect(params).toEqual([
        "budget",
        "copy",
        "Sam",
        "2026-12-16",
        "https://github.com/acme/flump/pull/12",
        null,
      ]);
      expect(review.checkedOn).toBe("2026-12-16");
    });

    it("takes today's UK date and refuses tomorrow's", async () => {
      // NOW is 23:30 UTC on 16 December; London is on GMT, so today is the 16th and the 17th is
      // in the future.
      const { service, query } = serviceWith(async () => []);
      const failure = await caught(
        service.addReview("budget", { ...validReview, checkedOn: "2026-12-17" }),
        BadRequestException,
      );
      expect(failure.getResponse()).toMatchObject({
        code: "validation_failed",
        issues: [{ path: "body.checkedOn", code: "custom" }],
      });
      expect(query).not.toHaveBeenCalled();
    });

    it.each([
      ["a step outside the list", { step: "vibes" }],
      ["an empty name", { checkedBy: "   " }],
      ["a name over 80 characters", { checkedBy: "a".repeat(81) }],
      ["a date that does not exist", { checkedOn: "2026-02-30" }],
      ["an http link", { link: "http://example.com/a" }],
      ["a link that is not a URL", { link: "javascript:alert(1)" }],
      ["a link over 500 characters", { link: `https://example.com/${"a".repeat(481)}` }],
      ["a note over 500 characters", { note: "a".repeat(501) }],
      ["an unknown field", { userId: "someone" }],
    ])("refuses %s", async (_name, change) => {
      const { service, query } = serviceWith(async () => []);
      await caught(service.addReview("budget", { ...validReview, ...change }), BadRequestException);
      expect(query).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown area", async () => {
      const { service, query } = serviceWith(async () => []);
      await caught(service.addReview("retiredArea", validReview), NotFoundException);
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe("removeReview", () => {
    it("deletes the review of that area", async () => {
      const { service, query } = serviceWith(async () => [[{ id: REVIEW_ID }], 1]);
      expect(await service.removeReview("budget", REVIEW_ID)).toEqual({ success: true });
      const [sql, params] = query.mock.calls[0] ?? [];
      expect(sql).toContain('WHERE "id" = $1 AND "feature_key" = $2');
      expect(params).toEqual([REVIEW_ID, "budget"]);
    });

    it("answers 404 when no review of that area has the id", async () => {
      const { service } = serviceWith(async () => [[], 0]);
      await caught(service.removeReview("budget", REVIEW_ID), NotFoundException);
    });

    it("answers 404 for an unknown area", async () => {
      const { service, query } = serviceWith(async () => []);
      await caught(service.removeReview("retiredArea", REVIEW_ID), NotFoundException);
      expect(query).not.toHaveBeenCalled();
    });
  });
});
