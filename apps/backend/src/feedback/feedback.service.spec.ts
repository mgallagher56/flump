import { FEEDBACK_ADMIN_LIST_MAX } from "@flump/api-contract";
import { BadRequestException, Logger, NotFoundException } from "@nestjs/common";
import type { DataSource, FindManyOptions } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { MockInstance } from "vite-plus/test";
import { z } from "zod";
import type { BetaPeopleService } from "../beta/beta-people.service";
import { FeedbackReport } from "../entities/feedback-report.entity";
import { caught } from "../testing/caught";
import { FeedbackService } from "./feedback.service";

const ID = "6f1c2a4e-8b3d-4c5e-9f00-112233445566";
const CREATED = new Date("2026-12-11T09:00:00.000Z");
const UPDATED = new Date("2026-12-11T10:30:00.000Z");

const valid = {
  kind: "bug",
  message: "  The budget page does not load.  ",
  source: "app.budget",
  appVersion: "1.4.0",
  platform: "web",
};

const storedRow = (over: Partial<FeedbackReport> = {}): FeedbackReport =>
  Object.assign(new FeedbackReport(), {
    id: ID,
    userId: "user_sender",
    kind: "bug",
    message: "The budget page does not load.",
    source: "app.budget",
    appVersion: "1.4.0",
    platform: "web",
    status: "new",
    githubIssueUrl: null,
    trelloCardUrl: null,
    createdAt: CREATED,
    updatedAt: UPDATED,
    ...over,
  });

function harness(options: { rows?: Array<FeedbackReport>; affected?: number } = {}) {
  const repo = {
    create: vi.fn((v: Partial<FeedbackReport>) => Object.assign(new FeedbackReport(), v)),
    save: vi.fn(async (v: FeedbackReport) => Object.assign(v, { id: ID })),
    find: vi.fn(async (_options?: FindManyOptions<FeedbackReport>) => options.rows ?? []),
    update: vi.fn(async () => ({ affected: options.affected ?? 1 })),
    delete: vi.fn(async () => ({ affected: options.affected ?? 1 })),
    findOneByOrFail: vi.fn(async () => storedRow({ status: "accepted" })),
  };
  const manager = { getRepository: () => repo };
  const transaction = vi.fn(async <R>(work: (m: typeof manager) => Promise<R>): Promise<R> =>
    work(manager),
  );
  // The service calls getRepository and transaction only; a plain object stands in for the rest.
  const dataSource: DataSource = Object.assign(Object.create(null), {
    getRepository: () => repo,
    transaction,
  });
  const contactsFor = vi.fn(
    async (ids: ReadonlyArray<string>) =>
      new Map(ids.map((id) => [id, { email: `${id}@mail.test`, name: null }])),
  );
  const people: BetaPeopleService = Object.assign(Object.create(null), { contactsFor });
  return { repo, transaction, contactsFor, service: new FeedbackService(dataSource, people) };
}

const ValidationBody = z.object({
  code: z.string(),
  issues: z.array(z.object({ path: z.string(), code: z.string() })),
});

const issuesOf = async (promise: Promise<unknown>) => {
  const error = await caught(promise, BadRequestException);
  const body = ValidationBody.parse(error.getResponse());
  expect(body.code).toBe("validation_failed");
  return body.issues.map((i) => i.path);
};

describe("FeedbackService", () => {
  let log: MockInstance<Logger["log"]>;

  beforeEach(() => {
    log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("create", () => {
    it("stores the five fields, trimmed, for the caller, inside a transaction", async () => {
      const h = harness();
      await expect(h.service.create("user_sender", valid)).resolves.toEqual({ id: ID });
      expect(h.transaction).toHaveBeenCalledTimes(1);
      expect(h.repo.create).toHaveBeenCalledWith({
        userId: "user_sender",
        kind: "bug",
        message: "The budget page does not load.",
        source: "app.budget",
        appVersion: "1.4.0",
        platform: "web",
      });
    });

    it("never logs the message", async () => {
      const h = harness();
      await h.service.create("user_sender", { ...valid, message: "my sort code is 12-34-56" });
      const lines = log.mock.calls.map((c) => String(c[0]));
      expect(lines).toEqual([`feedback_received feedbackId=${ID} kind=bug platform=web`]);
      expect(lines.join(" ")).not.toContain("sort code");
    });

    it("refuses an invalid body with 400 and writes nothing, even with the contract check off", async () => {
      const h = harness();
      expect(await issuesOf(h.service.create("u", { ...valid, kind: "praise" }))).toEqual([
        "body.kind",
      ]);
      expect(await issuesOf(h.service.create("u", { ...valid, message: "   " }))).toEqual([
        "body.message",
      ]);
      expect(
        await issuesOf(h.service.create("u", { ...valid, message: "a".repeat(4001) })),
      ).toEqual(["body.message"]);
      expect(await issuesOf(h.service.create("u", { ...valid, source: "app/budget" }))).toEqual([
        "body.source",
      ]);
      expect(await issuesOf(h.service.create("u", { ...valid, userId: "user_other" }))).toEqual([
        "body.userId",
      ]);
      expect(await issuesOf(h.service.create("u", undefined))).toEqual(["body.(root)"]);
      expect(h.transaction).not.toHaveBeenCalled();
    });

    it("keeps a 4000-character message", async () => {
      const h = harness();
      await h.service.create("u", { ...valid, message: "a".repeat(4000) });
      expect(h.repo.create.mock.calls[0]?.[0]?.message).toHaveLength(4000);
    });
  });

  describe("list", () => {
    it("reads newest first, capped, and adds each sender's sign-in email once per sender", async () => {
      const h = harness({
        rows: [storedRow(), storedRow({ id: "other", userId: "user_sender" })],
      });
      const res = await h.service.list({});
      expect(h.repo.find).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: "DESC", id: "DESC" },
        take: FEEDBACK_ADMIN_LIST_MAX,
      });
      expect(h.contactsFor).toHaveBeenCalledWith(["user_sender"]);
      expect(res.reports[0]).toEqual({
        id: ID,
        kind: "bug",
        message: "The budget page does not load.",
        source: "app.budget",
        appVersion: "1.4.0",
        platform: "web",
        status: "new",
        githubIssueUrl: null,
        trelloCardUrl: null,
        senderEmail: "user_sender@mail.test",
        createdAt: "2026-12-11T09:00:00.000Z",
        updatedAt: "2026-12-11T10:30:00.000Z",
      });
      expect(res.reports).toHaveLength(2);
    });

    it("filters by status, refuses an unknown one, and asks for no emails when empty", async () => {
      const h = harness();
      await h.service.list({ status: "dismissed" });
      expect(h.repo.find.mock.calls[0]?.[0]).toMatchObject({ where: { status: "dismissed" } });
      expect(h.contactsFor).not.toHaveBeenCalled();
      expect(await issuesOf(h.service.list({ status: "all" }))).toEqual(["query.status"]);
    });

    it("gives a null email when the provider has none", async () => {
      const h = harness({ rows: [storedRow()] });
      h.contactsFor.mockResolvedValueOnce(new Map());
      expect((await h.service.list(undefined)).reports[0]?.senderEmail).toBeNull();
    });
  });

  describe("update", () => {
    it("sets only the fields sent, and null removes a link", async () => {
      const h = harness();
      const dto = await h.service.update(
        ID,
        {
          status: "accepted",
          githubIssueUrl: "https://github.com/a/b/issues/7",
          trelloCardUrl: null,
        },
        undefined,
      );
      expect(h.repo.update).toHaveBeenCalledWith(
        { id: ID },
        {
          status: "accepted",
          githubIssueUrl: "https://github.com/a/b/issues/7",
          trelloCardUrl: null,
        },
      );
      expect(dto.status).toBe("accepted");
      expect(dto.senderEmail).toBe("user_sender@mail.test");
      // Field names only, never the link.
      expect(log.mock.calls.map((c) => String(c[0]))).toEqual([
        `feedback_updated feedbackId=${ID} fields=githubIssueUrl,status,trelloCardUrl`,
      ]);

      await h.service.update(ID, { status: "dismissed" }, undefined);
      expect(h.repo.update).toHaveBeenLastCalledWith({ id: ID }, { status: "dismissed" });
    });

    it("refuses a bad link, an empty body or a message edit with 400 and changes nothing", async () => {
      const h = harness();
      expect(
        await issuesOf(h.service.update(ID, { githubIssueUrl: "https://evil.test/1" }, undefined)),
      ).toEqual(["body.githubIssueUrl"]);
      expect(
        await issuesOf(
          h.service.update(ID, { trelloCardUrl: "https://trello.com/b/x" }, undefined),
        ),
      ).toEqual(["body.trelloCardUrl"]);
      expect(await issuesOf(h.service.update(ID, {}, undefined))).toEqual(["body.(root)"]);
      expect(await issuesOf(h.service.update(ID, { message: "x" }, undefined))).toContain(
        "body.message",
      );
      expect(h.repo.update).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown report", async () => {
      const h = harness({ affected: 0 });
      await expect(h.service.update(ID, { status: "accepted" }, undefined)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe("remove", () => {
    it("deletes by id and answers success; an unknown id is 404", async () => {
      const h = harness();
      await expect(h.service.remove(ID)).resolves.toEqual({ success: true });
      expect(h.repo.delete).toHaveBeenCalledWith({ id: ID });
      const missing = harness({ affected: 0 });
      await expect(missing.service.remove(ID)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
