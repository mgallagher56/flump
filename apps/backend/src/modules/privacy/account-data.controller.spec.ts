import "reflect-metadata";
import { Logger } from "@nestjs/common";
import type { CanActivate, ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { ObservabilityModule } from "../../observability/observability.module";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { USER_DATA } from "../../user-data/user-data";
import { AccountDataController } from "./account-data.controller";
import { AccountDeletionService } from "./account-deletion.service";
import { AccountExportService } from "./account-export.service";

type Write = (chunk: string) => Promise<void>;

const secondsAgo = (seconds: number) => Math.floor(Date.now() / 1000) - seconds;
/** When the caller last signed in: a moment ago, unless a test says otherwise. */
let authTime = 0;

class SignedInAs implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<AuthenticatedRequest>().user = { id: "user-123", authTime };
    return true;
  }
}

const deleteAccount = vi.fn();
const writeExport = vi.fn();
const writeCsvExport = vi.fn();

describe("AccountDataController (BE-04)", () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      // The shared error envelope.
      imports: [ObservabilityModule],
      controllers: [AccountDataController],
      providers: [
        { provide: AccountDeletionService, useValue: { deleteAccount } },
        { provide: AccountExportService, useValue: { writeExport, writeCsvExport } },
        { provide: USER_DATA, useValue: FLUMP_USER_DATA },
      ],
    })
      .overrideGuard(AuthGuard)
      .useClass(SignedInAs)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    authTime = secondsAgo(30);
    deleteAccount.mockReset().mockResolvedValue({ status: "deleted" });
    writeExport.mockReset();
    writeCsvExport.mockReset();
  });

  it.each([
    ["no body", undefined],
    ["the wrong phrase", { confirmation: "delete" }],
    ["the reset phrase", { confirmation: "RESET" }],
  ])("rejects a deletion with %s with a 400 and deletes nothing", async (_label, body) => {
    await http().delete("/user-profile").send(body).expect(400);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("needs a recent sign-in to delete, checked after the phrase", async () => {
    authTime = secondsAgo(3600);
    const refused = await http().delete("/user-profile").send({ confirmation: "DELETE" });
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: "recent_login_required" });
    await http().delete("/user-profile").send({ confirmation: "delete" }).expect(400);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("deletes the caller's own account and returns the service outcome", async () => {
    deleteAccount.mockResolvedValue({ status: "identity_pending" });
    const res = await http()
      .delete("/user-profile")
      .send({ confirmation: "DELETE", userId: "someone-else" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "identity_pending" });
    expect(deleteAccount.mock.calls).toEqual([["user-123"]]);
  });

  it("streams the document as a no-store attachment", async () => {
    writeExport.mockImplementation(async (_id: string, write: Write) => {
      await write('{"schemaVersion":1');
      await write("}");
    });
    const res = await http().get("/user-profile/export").expect(200);
    expect(writeExport).toHaveBeenCalledWith("user-123", expect.any(Function), expect.any(Date));
    expect(res.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(res.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.text).toBe('{"schemaVersion":1}');
  });

  it("answers 503 if the export fails before any byte, and cuts the stream if after", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    writeExport.mockRejectedValueOnce(new Error("db down"));
    const early = await http().get("/user-profile/export");
    expect(early.status).toBe(503);
    expect(early.headers["content-disposition"]).toBeUndefined();

    writeExport.mockImplementationOnce(async (_id: string, write: Write) => {
      await write("{");
      throw new Error("db down");
    });
    // The connection is dropped, so a client never takes the half it got for the whole file.
    await expect(http().get("/user-profile/export")).rejects.toThrow(/aborted|hang up/);
  });

  it("streams the full CSV and one section's as uncached attachments", async () => {
    writeCsvExport.mockImplementation((_id: string, write: Write, options: { section?: string }) =>
      write(options.section ? "id,name\r\n" : "section,profile\r\n"),
    );
    const full = await http().get("/user-profile/export/csv").expect(200);
    expect(writeCsvExport).toHaveBeenLastCalledWith("user-123", expect.any(Function), {
      section: undefined,
    });
    expect(full.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(full.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(full.headers["cache-control"]).toBe("no-store");
    expect(full.headers["x-content-type-options"]).toBe("nosniff");
    expect(full.text).toBe("section,profile\r\n");

    const one = await http().get("/user-profile/export/csv?section=accounts").expect(200);
    expect(writeCsvExport).toHaveBeenLastCalledWith("user-123", expect.any(Function), {
      section: "accounts",
    });
    expect(one.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-accounts-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
  });

  it.each(["bogus", "__proto__"])("rejects the section %s with a 400", async (section) => {
    await http().get(`/user-profile/export/csv?section=${section}`).expect(400);
    expect(writeCsvExport).not.toHaveBeenCalled();
  });
});
