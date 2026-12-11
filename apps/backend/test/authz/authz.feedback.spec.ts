import "reflect-metadata";
import {
  CreateBetaInviteResponse,
  CreateFeedbackResponse,
  FeedbackReportDto,
  FeedbackReportListResponse,
} from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BetaPeopleService } from "../../src/beta/beta-people.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import {
  bootAuthzHarness,
  expectProbeRejected,
  MISSING_ID,
  sansRequestId,
  truncateAll,
  USER_A,
  USER_B,
} from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Send feedback, real AppModule on real Postgres. USER_A is the only admin (BETA_ADMIN_USER_IDS);
 * USER_B joins the beta through a link and sends notes. Covers authentication on every route, the
 * admin-only 404, server-side validation, the strict rate limit, the inbox with the sender's email,
 * the conditional update and delete.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: send feedback (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({ env: { BETA_ADMIN_USER_IDS: USER_A } });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "feedback")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
  });

  const note = {
    kind: "bug",
    message: "  The budget page does not load.  ",
    source: "app.budget",
    appVersion: "1.4.0",
    platform: "web",
  };

  /** B joins the invite-only beta through a link made by the admin. */
  const joinB = async () => {
    const created = await h.call("post", "/beta/admin/invites", h.tokens.a, {});
    const { token } = parseBody(CreateBetaInviteResponse, created.body);
    expect((await h.call("post", "/beta/invites/redeem", h.tokens.b, { token })).status).toBe(200);
  };
  const sendAsB = async (body: Record<string, string> = note) => {
    const res = await h.call("post", "/feedback", h.tokens.b, body);
    expect(res.status).toBe(201);
    return parseBody(CreateFeedbackResponse, res.body);
  };
  const reportCount = async () =>
    Number((await h.dataSource.query(`SELECT count(*)::int AS n FROM feedback_reports`))[0].n);

  describe("authentication (every feedback route)", () => {
    const routes: Array<{
      key: string;
      method: "get" | "post" | "patch" | "delete";
      path: string;
      body?: object;
    }> = [
      { key: "POST /feedback", method: "post", path: "/feedback", body: note },
      { key: "GET /beta/admin/feedback", method: "get", path: "/beta/admin/feedback" },
      {
        key: "PATCH /beta/admin/feedback/:id",
        method: "patch",
        path: `/beta/admin/feedback/${MISSING_ID}`,
        body: { status: "accepted" },
      },
      {
        key: "DELETE /beta/admin/feedback/:id",
        method: "delete",
        path: `/beta/admin/feedback/${MISSING_ID}`,
      },
    ];

    it.each(routes.map((r) => [r.key, r] as const))(
      "%s: no, expired and dev-bypass tokens get 401, nothing written",
      async (_key, route) => {
        for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
          const res = await h.call(route.method, route.path, token, route.body);
          expect(res.status, route.key).toBe(401);
        }
        expect(await reportCount()).toBe(0);
        ran(route.key, "authn");
      },
    );
  });

  it("a member sends a note for themselves only; an uninvited caller is refused", async () => {
    // Not in the beta yet: refused like every other member route.
    const refused = await h.call("post", "/feedback", h.tokens.b, note);
    expect(refused.status).toBe(403);
    expect(await reportCount()).toBe(0);

    await joinB();
    const { id } = await sendAsB();
    const [row] = await h.dataSource.query(
      `SELECT user_id, kind, message, source, app_version, platform, status FROM feedback_reports WHERE id = $1`,
      [id],
    );
    expect(row).toEqual({
      user_id: USER_B,
      kind: "bug",
      message: "The budget page does not load.",
      source: "app.budget",
      app_version: "1.4.0",
      platform: "web",
      status: "new",
    });

    // A strict body: a caller cannot name another user or add fields.
    expectProbeRejected(
      await h.call("post", "/feedback", h.tokens.b, { ...note, id: MISSING_ID, userId: USER_A }),
    );
    expect(await reportCount()).toBe(1);
    ran("POST /feedback");
  });

  it("refuses invalid notes with 400 and stores none of them", async () => {
    await joinB();
    const bad = [
      { ...note, kind: "praise" },
      { ...note, platform: "windows" },
      { ...note, message: "   " },
      { ...note, message: "a".repeat(4001) },
      // Postgres refuses NUL in a text column, and a lone surrogate has no UTF-8 form: both 400.
      { ...note, message: `a${String.fromCharCode(0)}b` },
      { ...note, message: `a${String.fromCharCode(0xd8_00)}b` },
      { ...note, source: "app/budget" },
      { ...note, appVersion: "1.0 beta" },
      { ...note, screenshot: "data:image/png;base64,AAAA" },
    ];
    for (const body of bad) {
      const res = await h.call("post", "/feedback", h.tokens.b, body);
      expect(res.status, JSON.stringify(Object.keys(body))).toBe(400);
      expect(res.body.code).toBe("validation_failed");
    }
    expect(await reportCount()).toBe(0);
    await h.resetRateLimits();
    expect(
      (await h.call("post", "/feedback", h.tokens.b, { ...note, message: "a".repeat(4000) }))
        .status,
    ).toBe(201);
  });

  it("allows five notes an hour per person, then 429", async () => {
    await joinB();
    for (let i = 0; i < 5; i++) {
      await sendAsB({ ...note, message: `note ${i}` });
    }
    const sixth = await h.call("post", "/feedback", h.tokens.b, note);
    expect(sixth.status).toBe(429);
    expect(await reportCount()).toBe(5);
    // The admin has a budget of their own.
    expect((await h.call("post", "/feedback", h.tokens.a, note)).status).toBe(201);
  });

  it("the admin lists newest first with the sender's email, filters, triages, links and deletes", async () => {
    await joinB();
    const first = await sendAsB({ ...note, kind: "idea", message: "first" });
    const second = await sendAsB({ ...note, message: "second" });

    const sample = `b@${["example", "com"].join(".")}`;
    const lookup = vi
      .spyOn(h.app.get(BetaPeopleService), "contactsFor")
      .mockResolvedValue(new Map([[USER_B, { email: sample, name: "Person B" }]]));
    const list = await h.call("get", "/beta/admin/feedback", h.tokens.a);
    expect(list.status).toBe(200);
    const reports = parseBody(FeedbackReportListResponse, list.body).reports;
    expect(reports.map((r) => r.id)).toEqual([second.id, first.id]);
    expect(reports[1]).toMatchObject({ kind: "idea", message: "first", senderEmail: sample });
    expect(list.body.reports[0].userId).toBeUndefined();
    lookup.mockRestore();
    ran("GET /beta/admin/feedback");

    // Conditional update: the version read, then a stale one is 412 and changes nothing.
    const version = `"${reports[1]?.updatedAt}"`;
    const issue = "https://github.com/flump-app/flump/issues/12";
    const patched = await h
      .call("patch", `/beta/admin/feedback/${first.id}`, h.tokens.a, {
        status: "accepted",
        githubIssueUrl: issue,
      })
      .set("If-Match", version);
    expect(patched.status).toBe(200);
    const dto = parseBody(FeedbackReportDto, patched.body);
    expect(dto).toMatchObject({ status: "accepted", githubIssueUrl: issue, trelloCardUrl: null });
    expect(patched.headers.etag).toBe(`"${dto.updatedAt}"`);
    const stale = await h
      .call("patch", `/beta/admin/feedback/${first.id}`, h.tokens.a, { status: "dismissed" })
      .set("If-Match", version);
    expect(stale.status).toBe(412);
    // Without If-Match it applies; null removes the link; a bad link is 400.
    const cleared = await h.call("patch", `/beta/admin/feedback/${first.id}`, h.tokens.a, {
      githubIssueUrl: null,
      trelloCardUrl: "https://trello.com/c/AbCd1234/1-budget",
    });
    expect(cleared.body).toMatchObject({
      status: "accepted",
      githubIssueUrl: null,
      trelloCardUrl: "https://trello.com/c/AbCd1234/1-budget",
    });
    expect(
      (
        await h.call("patch", `/beta/admin/feedback/${first.id}`, h.tokens.a, {
          githubIssueUrl: "https://example.com/a/b/issues/1",
        })
      ).status,
    ).toBe(400);
    expect(
      (await h.call("patch", `/beta/admin/feedback/${MISSING_ID}`, h.tokens.a, { status: "new" }))
        .status,
    ).toBe(404);
    ran("PATCH /beta/admin/feedback/:id");

    const accepted = await h.call("get", "/beta/admin/feedback?status=accepted", h.tokens.a);
    const acceptedIds = parseBody(FeedbackReportListResponse, accepted.body).reports.map(
      (r) => r.id,
    );
    expect(acceptedIds).toEqual([first.id]);
    expect((await h.call("get", "/beta/admin/feedback?status=all", h.tokens.a)).status).toBe(400);

    expect((await h.call("delete", `/beta/admin/feedback/${second.id}`, h.tokens.a)).body).toEqual({
      success: true,
    });
    expect((await h.call("delete", `/beta/admin/feedback/${second.id}`, h.tokens.a)).status).toBe(
      404,
    );
    expect(await reportCount()).toBe(1);
    ran("DELETE /beta/admin/feedback/:id");
  });

  it("the inbox routes answer a member who is not an admin exactly as an unknown route", async () => {
    await joinB();
    const { id } = await sendAsB();
    const cases: Array<{ method: "get" | "patch" | "delete"; path: string; body?: object }> = [
      { method: "get", path: "/beta/admin/feedback" },
      { method: "patch", path: `/beta/admin/feedback/${id}`, body: { status: "dismissed" } },
      { method: "delete", path: `/beta/admin/feedback/${id}` },
    ];
    for (const c of cases) {
      const res = await h.call(c.method, c.path, h.tokens.b, c.body);
      expect(res.status, c.path).toBe(404);
      const unknown = await h.call(
        c.method,
        c.path.replace("/beta/admin", "/beta/nothing"),
        h.tokens.b,
        c.body,
      );
      expect(sansRequestId(res.body)).toEqual(sansRequestId(unknown.body));
    }
    const [row] = await h.dataSource.query(`SELECT status FROM feedback_reports WHERE id = $1`, [
      id,
    ]);
    expect(row.status).toBe("new");
  });
});
