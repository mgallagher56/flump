import type { AccountExportKey } from "@flump/api-contract";
import { DataSource, EntityManager, Repository } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DownloadDeadlineError } from "../../common/stream-download";
import { BusinessMember } from "../../entities/business-member.entity";
import { SplitPerson } from "../../entities/split-person.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { USER_DATA_REGISTRY } from "../../product/user-data-registry";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { must } from "../../testing/must";
import { rowsOfUser } from "../../user-data/user-data";
import { AccountExportService } from "./account-export.service";

const PERSON = ["user", "export", "rules"].join("_");

const DATA_SECTIONS: ReadonlyArray<AccountExportKey> = [
  "profile",
  "retirementPlan",
  "accounts",
  "accountDetails",
  "accountGoals",
  "transactions",
  "bankConnections",
  "budgetEntries",
  "taxRecords",
  "snapshotCheckins",
  "importBatches",
  "mcpTokens",
  "agentAuditEvents",
  "invoicingSettings",
  "workLogEntries",
  "invoices",
  "feedbackReports",
  "payHours",
  "payHistory",
  "workTimers",
  "businessCosts",
  "businessPayments",
  "businessDates",
  "businessMoneyIn",
  "businesses",
  "plans",
  "askAnswers",
  "mcpOAuthConnections",
];

const BOOKKEEPING_SECTIONS: ReadonlyArray<AccountExportKey> = [
  "consents",
  "auditEvents",
  "newsEmails",
];

const tableOf = (key: AccountExportKey) =>
  must(
    USER_DATA_REGISTRY.find((table) => table.key === key),
    key,
  );
const entityOf = (key: AccountExportKey) => tableOf(key).entity;

const answerWhenRowsAreIn = async (holder: unknown) => {
  const ds = new DataSource({ type: "postgres" });
  const asked: Array<[unknown, unknown]> = [];
  vi.spyOn(ds, "getRepository").mockImplementation((entity) => {
    const repository = new Repository(entity, ds.manager);
    vi.spyOn(repository, "exists").mockImplementation(async (options) => {
      asked.push([entity, options]);
      return entity === holder;
    });
    return repository;
  });
  const service = new AccountExportService(ds, new InMemoryReceiptObjectStore(), FLUMP_USER_DATA);
  return { answer: await service.hasExportableData(PERSON), asked };
};

describe("what counts as data to export", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(DATA_SECTIONS)("says yes when only %s has a row", async (key) => {
    expect((await answerWhenRowsAreIn(entityOf(key))).answer).toBe(true);
  });

  it.each(BOOKKEEPING_SECTIONS)("says no when only %s has a row", async (key) => {
    expect((await answerWhenRowsAreIn(entityOf(key))).answer).toBe(false);
  });

  it("says yes for a person whose only trace is an expense group, or somebody else's business", async () => {
    expect((await answerWhenRowsAreIn(SplitPerson)).answer).toBe(true);
    expect((await answerWhenRowsAreIn(BusinessMember)).answer).toBe(true);
  });

  it("asks about the caller's own rows in every data section, even after a yes", async () => {
    const { asked } = await answerWhenRowsAreIn(UserProfile);
    expect(asked.slice(0, 2)).toEqual(
      [SplitPerson, BusinessMember].map((entity) => [entity, { where: { memberUserId: PERSON } }]),
    );
    expect(asked).toHaveLength(DATA_SECTIONS.length + 2);
    for (const key of DATA_SECTIONS) {
      expect(asked).toContainEqual([entityOf(key), { where: rowsOfUser(tableOf(key), PERSON) }]);
    }
  });
});

const exporter = () => {
  const ds = new DataSource({ type: "postgres" });
  const manager = new EntityManager(ds);
  vi.spyOn(manager, "query").mockResolvedValue([]);
  vi.spyOn(Repository.prototype, "insert").mockResolvedValue({
    identifiers: [],
    generatedMaps: [],
    raw: [],
  });
  vi.spyOn(Repository.prototype, "find").mockResolvedValue([]);
  vi.spyOn(Repository.prototype, "findOne").mockResolvedValue(null);
  vi.spyOn(ds, "transaction").mockImplementation(async (first, second) => {
    const run = typeof first === "function" ? first : must(second, "the work");
    return run(manager);
  });
  return new AccountExportService(ds, new InMemoryReceiptObjectStore(), FLUMP_USER_DATA);
};

describe("the export deadline", () => {
  const START = new Date("2026-11-20T09:00:00.000Z");

  beforeEach(() => {
    vi.useFakeTimers({ now: START });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("names the error a slow client gets", () => {
    const error = new DownloadDeadlineError();
    expect([error.name, error.message]).toEqual([
      "DownloadDeadlineError",
      "download deadline exceeded",
    ]);
  });

  it("leaves no timer running after a finished export", async () => {
    const chunks: Array<string> = [];
    await exporter().writeCsvExport(
      PERSON,
      async (chunk) => {
        chunks.push(chunk);
      },
      { section: "businesses" },
    );
    expect(chunks).toEqual([
      "id,name,ownerName,joinedAt,balanceAmount,balanceDate,createdAt,updatedAt\r\n",
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer running after the client's connection fails", async () => {
    await expect(
      exporter().writeCsvExport(PERSON, () => Promise.reject(new Error("client gone")), {
        section: "businesses",
      }),
    ).rejects.toThrow("client gone");
    expect(vi.getTimerCount()).toBe(0);
  });
});
