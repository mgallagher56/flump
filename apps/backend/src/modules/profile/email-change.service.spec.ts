import { HttpException, Logger } from "@nestjs/common";
import { InsertResult } from "typeorm";
import type { QueryDeepPartialEntity } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { AuditEvent } from "../../entities/audit-event.entity";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { DisabledMailer, InMemoryMailer, MailError } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { EmailChangeService } from "./email-change.service";
import type { EmailChangeDb } from "./email-change.service";

const USER = ["user", "1"].join("_");
const OLD = "old@example.test";
const SESSION = ["session", "1"].join("_");
const NEW = "new@example.test";
const NOW = new Date("2026-12-23T14:00:00.000Z");
const secondsLater = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const CODE = InMemoryIdentityAdapter.EMAIL_CHANGE_CODE;

interface SetUp {
  mailer?: Mailer;
}

const setUp = ({ mailer = new InMemoryMailer() }: SetUp = {}) => {
  const identity = new InMemoryIdentityAdapter();
  identity.emails.set(USER, OLD);
  const insert = vi.fn(
    async (_row: QueryDeepPartialEntity<AuditEvent>): Promise<InsertResult> => new InsertResult(),
  );
  const db: EmailChangeDb = {
    transaction: (work) => work({ getRepository: () => ({ insert }) }),
  };
  const service = new EmailChangeService(identity, mailer, db);
  return { service, identity, insert };
};

/** The HTTP status and code a refusal answers with. */
const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (error: unknown) => {
      if (!(error instanceof HttpException)) {
        throw error;
      }
      const answer = error.getResponse();
      return {
        status: error.getStatus(),
        code: typeof answer === "object" && "code" in answer ? answer.code : undefined,
      };
    },
  );

describe("EmailChangeService", () => {
  const logged: Array<string> = [];

  beforeEach(() => {
    logged.length = 0;
    vi.useFakeTimers({ now: NOW });
    for (const level of ["warn", "error"] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((message: string) => {
        logged.push(message);
      });
    }
  });

  afterEach(() => {
    // Neither address may reach a log, whatever went wrong.
    expect(logged.join("\n")).not.toContain("@example.test");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends the code to the new address and changes nothing yet", async () => {
    const { service, identity } = setUp();
    await expect(service.start(USER, NEW)).resolves.toEqual({
      expiresAt: "2026-12-23T14:00:00.000Z",
    });
    expect(identity.pendingEmails.get(USER)).toBe(NEW);
    expect(identity.emails.get(USER)).toBe(OLD);
  });

  it("refuses the address they already have, whatever its case", async () => {
    const { service, identity } = setUp();
    expect(await refusal(service.start(USER, "OLD@Example.test"))).toEqual({
      status: 409,
      code: "email_unchanged",
    });
    expect(identity.pendingEmails.size).toBe(0);
  });

  it("offers no change when the old address could not be told", async () => {
    const { service, identity } = setUp({ mailer: new DisabledMailer() });
    expect((await refusal(service.start(USER, NEW)))?.status).toBe(503);
    identity.pendingEmails.set(USER, NEW);
    expect((await refusal(service.confirm(USER, CODE, SESSION)))?.status).toBe(503);
    expect(identity.emails.get(USER)).toBe(OLD);
  });

  it("answers 503 when the current address cannot be read", async () => {
    const { service, identity } = setUp();
    identity.emails.clear();
    expect((await refusal(service.start(USER, NEW)))?.status).toBe(503);
    vi.spyOn(identity, "getUserEmail").mockRejectedValue(new Error(`down: ${OLD}`));
    expect((await refusal(service.start(USER, NEW)))?.status).toBe(503);
  });

  it("does not say why the provider refused an address, and reports an outage as one", async () => {
    const { service, identity } = setUp();
    identity.emailChangeFailure = new Error("down");
    expect((await refusal(service.start(USER, NEW)))?.status).toBe(503);
    const { EmailChangeRefusedError } = await import("../../identity/identity.adapter.js");
    identity.emailChangeFailure = new EmailChangeRefusedError();
    expect(await refusal(service.start(USER, NEW))).toEqual({
      status: 422,
      code: "email_change_refused",
    });
  });

  it("makes the change, records it without either address, and tells the old one", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity, insert } = setUp({ mailer });
    await service.start(USER, NEW);
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: NEW });
    expect(insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ userId: USER, action: "user.email_changed", metadata: {} }),
    );
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(JSON.stringify(mailer.sent)).not.toContain(NEW);
    expect(identity.endedOtherSessions).toEqual([
      { userId: USER, keep: SESSION, startedBefore: NOW },
    ]);
  });

  it("refuses a wrong code, and tells nobody", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity, insert } = setUp({ mailer });
    await service.start(USER, NEW);
    expect(await refusal(service.confirm(USER, "000000", SESSION))).toEqual({
      status: 422,
      code: "email_change_code_refused",
    });
    expect(insert).not.toHaveBeenCalled();
    expect(identity.endedOtherSessions).toEqual([]);
    expect(mailer.sent).toEqual([]);
  });

  it("finds a change whose answer was lost, and still tells the old address", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity } = setUp({ mailer });
    vi.spyOn(identity, "confirmEmailChange").mockImplementation(async () => {
      identity.emails.set(USER, NEW);
      throw new Error("socket closed");
    });
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: NEW });
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
  });

  it("tells the old address about a change confirmed after the time allowed", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity } = setUp({ mailer });
    vi.spyOn(identity, "confirmEmailChange").mockReturnValue(
      new Promise((resolve) => {
        setTimeout(() => resolve(NEW), 11_000);
      }),
    );
    const outcome = refusal(service.confirm(USER, CODE, SESSION));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await outcome)?.status).toBe(503);
    expect(mailer.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(identity.endedOtherSessions).toEqual([
      { userId: USER, keep: SESSION, startedBefore: secondsLater(10) },
    ]);
  });

  it("tells the old address when the answer is late and the address cannot be read meanwhile", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity, insert } = setUp({ mailer });
    vi.spyOn(identity, "confirmEmailChange").mockReturnValue(
      new Promise((resolve) => {
        setTimeout(() => resolve(NEW), 11_000);
      }),
    );
    const lookup = vi.spyOn(identity, "getUserEmail").mockResolvedValueOnce(OLD);
    lookup.mockRejectedValue(new Error("down"));
    const outcome = refusal(service.confirm(USER, CODE, SESSION));
    await vi.advanceTimersByTimeAsync(11_000);
    expect((await outcome)?.status).toBe(503);
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("finds a change made after the provider failed, once it can be read, and tells it once", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity, insert } = setUp({ mailer });
    vi.spyOn(identity, "confirmEmailChange").mockRejectedValue(new Error("socket closed"));
    expect((await refusal(service.confirm(USER, CODE, SESSION)))?.status).toBe(503);
    await vi.advanceTimersByTimeAsync(5000);
    expect(mailer.sent).toEqual([]);
    identity.emails.set(USER, NEW);
    await vi.advanceTimersByTimeAsync(200_000);
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(identity.endedOtherSessions).toEqual([
      { userId: USER, keep: SESSION, startedBefore: NOW },
    ]);
  });

  it("ends no session, and says so in the log, when the request names none to keep", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity } = setUp({ mailer });
    await service.start(USER, NEW);
    await expect(service.confirm(USER, CODE, undefined)).resolves.toEqual({ email: NEW });
    expect(identity.endedOtherSessions).toEqual([]);
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(logged).toEqual(["Email changed, but other sessions not ended: no current session id"]);
  });

  it("tells the old address once when a second try works while the first is followed up", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity, insert } = setUp({ mailer });
    await service.start(USER, NEW);
    vi.spyOn(identity, "confirmEmailChange").mockRejectedValueOnce(new Error("socket closed"));
    expect((await refusal(service.confirm(USER, CODE, SESSION)))?.status).toBe(503);
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: NEW });
    await vi.advanceTimersByTimeAsync(200_000);
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("says in the log when it never found out", async () => {
    const { service, identity } = setUp();
    vi.spyOn(identity, "confirmEmailChange").mockRejectedValue(new Error("socket closed"));
    const lookup = vi.spyOn(identity, "getUserEmail").mockResolvedValueOnce(OLD);
    lookup.mockRejectedValue(new Error("down"));
    expect((await refusal(service.confirm(USER, CODE, SESSION)))?.status).toBe(503);
    await vi.advanceTimersByTimeAsync(200_000);
    expect(logged).toContain("Email change with a lost answer: the address could not be checked");
  });

  it("tells nobody when a lost answer turns out to have changed nothing", async () => {
    const mailer = new InMemoryMailer();
    const { service, identity, insert } = setUp({ mailer });
    vi.spyOn(identity, "confirmEmailChange").mockRejectedValue(new Error("socket closed"));
    expect((await refusal(service.confirm(USER, CODE, SESSION)))?.status).toBe(503);
    await vi.advanceTimersByTimeAsync(200_000);
    expect(mailer.sent).toEqual([]);
    expect(insert).not.toHaveBeenCalled();
  });

  it("still answers when the change cannot be recorded", async () => {
    const mailer = new InMemoryMailer();
    const { service, insert } = setUp({ mailer });
    insert.mockRejectedValue(new Error("db down"));
    await service.start(USER, NEW);
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: NEW });
    expect(mailer.sent).toHaveLength(1);
    expect(logged).toContain("Email change not recorded: Error (db down)");
  });

  it("still answers when the other sessions cannot be ended, or are slow to end", async () => {
    const { service, identity } = setUp();
    const end = vi.spyOn(identity, "endOtherSessions");
    end.mockRejectedValueOnce(new Error("down"));
    await service.start(USER, NEW);
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: NEW });
    await vi.advanceTimersByTimeAsync(0);
    expect(logged).toContain("Email changed, but other sessions not ended: Error (down)");
    end.mockReturnValueOnce(new Promise(() => {}));
    await service.start(USER, OLD);
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: OLD });
  });

  it("tries the notice again with the same key, without holding up the answer", async () => {
    const mailer = new InMemoryMailer();
    const send = vi.spyOn(mailer, "send");
    mailer.failWith = new MailError("unavailable");
    const { service } = setUp({ mailer });
    await service.start(USER, NEW);
    await expect(service.confirm(USER, CODE, SESSION)).resolves.toEqual({ email: NEW });
    expect(send).toHaveBeenCalledTimes(1);
    mailer.failWith = null;
    await vi.advanceTimersByTimeAsync(2000);
    expect(mailer.sent.map((message) => message.to)).toEqual([OLD]);
    expect(new Set(send.mock.calls.map(([message]) => message.idempotencyKey)).size).toBe(1);
  });

  it("gives up after three tries, or at once on a refusal, and logs it", async () => {
    const mailer = new InMemoryMailer();
    const send = vi.spyOn(mailer, "send");
    mailer.failWith = new MailError("unavailable");
    const { service } = setUp({ mailer });
    await service.start(USER, NEW);
    await service.confirm(USER, CODE, SESSION);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(3);
    expect(logged).toEqual([expect.stringContaining("Email change notice not sent")]);

    send.mockClear();
    mailer.failWith = new MailError("rejected", 403);
    await service.start(USER, OLD);
    await service.confirm(USER, CODE, SESSION);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
