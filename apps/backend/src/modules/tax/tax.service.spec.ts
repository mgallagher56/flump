import {
  decryptReceiptBytes,
  encryptReceiptBytes,
  encryptReceiptData,
} from "@flump/banking/server";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { In } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { PlanService } from "../../billing/plan.service";
import type { Account } from "../../entities/account.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { accountRow } from "../../testing/account-row";
import { allowAllPlanService } from "../../testing/billingDeps";
import { fakeRepository } from "../../testing/fake-repository";
import { createInMemoryRepository } from "../../testing/in-memory-repository";
import { CountingReceiptCleanup, receiptStoreDeps } from "../../testing/receiptStoreDeps";
import { annualRecordEndDate, MAX_BULK_TAX_RECORDS, TaxService } from "./tax.service";

const base = {
  type: "income",
  source: "paye",
  category: "paye_bonus",
  name: "Bonus",
  amount: 1000,
};

/** An in-memory repository whose manager runs `work` against a separate transactional copy. */
const withManager = () => {
  const outside = createInMemoryRepository();
  const inside = createInMemoryRepository();
  const transaction = vi.fn(async (work: (em: unknown) => Promise<unknown>) =>
    work({ getRepository: () => inside }),
  );
  Object.assign(outside, { manager: { transaction } });
  return { outside, inside, transaction };
};

/** The account repository with no rows: these tests send no account link, or a refused one. */
const noAccounts = () => fakeRepository<Account>();

const managedService = () => {
  const { outside, inside, transaction } = withManager();
  const service = new TaxService(outside as never, noAccounts(), ...receiptStoreDeps());
  return { service, outside, inside, transaction };
};

describe("annualRecordEndDate (audit M1)", () => {
  it("ends the UK tax year that contains the date, which starts on 6 April", () => {
    expect(annualRecordEndDate("2026-04-03")).toBe("2026-04-05"); // 2025/26
    expect(annualRecordEndDate("2026-04-05")).toBe("2026-04-05");
    expect(annualRecordEndDate("2026-04-06")).toBe("2027-04-05"); // 2026/27
    expect(annualRecordEndDate("2026-01-31")).toBe("2026-04-05");
    expect(annualRecordEndDate("2026-12-31")).toBe("2027-04-05");
  });
});

describe("TaxService.createBulk (audit M3)", () => {
  it("writes caps and records through one transaction's repository", async () => {
    const { outside, inside, service, transaction } = managedService();

    const created = await service.createBulk("u1", {
      records: [{ ...base, frequency: "annual", date: "2026-04-03" } as never],
      capPreviousRecordIds: [{ id: "00000000-0000-4000-8000-000000000001", endDate: "2026-04-05" }],
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ userId: "u1", endDate: "2026-04-05", hasReceipt: false });
    expect(inside.rows).toHaveLength(1);
    expect(outside.rows).toHaveLength(0);
  });

  it("refuses a salary record with a 400 even with the contract check off (slice 6)", async () => {
    const { service, transaction } = managedService();
    await expect(
      service.createBulk("u1", {
        records: [{ ...base, source: "paye", category: "paye_salary", date: "2026-05-01" }],
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
    await expect(
      service.createRecord("u1", { ...base, source: "paye", category: "paye_salary" } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects a cap id that is not a uuid with a 400 before opening a transaction", async () => {
    const { service, transaction } = managedService();
    await expect(
      service.createBulk("u1", {
        records: [{ ...base, date: "2026-05-01" }],
        capPreviousRecordIds: [{ id: "not-a-uuid", endDate: "2026-04-05" }],
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("validates everything before opening the transaction", async () => {
    const { service, transaction } = managedService();

    await expect(
      service.createBulk("u1", {
        records: [{ ...base, frequency: "monthly", date: "2026-02-30" } as never],
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createBulk("u1", {
        records: [],
        capPreviousRecordIds: [{ id: "x", endDate: "not-a-date" }],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("opens no transaction for an empty request", async () => {
    const { outside, transaction } = withManager();
    expect(
      await new TaxService(outside as never, noAccounts(), ...receiptStoreDeps()).createBulk("u1", {
        records: [],
      }),
    ).toEqual([]);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("propagates a failed write so the transaction rolls back", async () => {
    const outside = createInMemoryRepository();
    const failing = {
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      create: (rows: unknown) => rows,
      save: vi.fn().mockRejectedValue(new Error("insert failed")),
    };
    Object.assign(outside, {
      manager: {
        transaction: (work: (em: unknown) => Promise<unknown>) =>
          work({ getRepository: () => failing }),
      },
    });

    await expect(
      new TaxService(outside as never, noAccounts(), ...receiptStoreDeps()).createBulk("u1", {
        records: [{ ...base, frequency: "monthly", date: "2026-05-01" } as never],
        capPreviousRecordIds: [
          { id: "00000000-0000-4000-8000-000000000001", endDate: "2026-04-05" },
        ],
      }),
    ).rejects.toThrow("insert failed");
    expect(failing.update).toHaveBeenCalledTimes(1);
  });
});

describe("TaxService.deleteBulk", () => {
  const ID = "00000000-0000-4000-8000-000000000001";

  it("deletes by id and owner in one transaction, and says how many were there", async () => {
    const remove = vi.fn().mockResolvedValue({ affected: 1 });
    const { service, inside, transaction } = managedService();
    Object.assign(inside, { delete: remove });
    await expect(service.deleteBulk("u1", { ids: [ID] })).resolves.toEqual({ deleted: 1 });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls).toEqual([[{ id: In([ID]), userId: "u1" }]]);
  });

  it.each([
    ["no ids", []],
    ["an id that is not a uuid", ["x"]],
    ["more than one request takes", Array.from({ length: 501 }, () => ID)],
  ])("refuses %s even with the contract check off", async (_name, ids) => {
    const { service, transaction } = managedService();
    await expect(service.deleteBulk("u1", { ids })).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("TaxService.readReceipt from the legacy column (before the move job)", () => {
  const RECORD_ID = "00000000-0000-4000-8000-0000000000aa";
  // A minimal PDF: the magic bytes are all the sniffer checks.
  const pdfDataUrl = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n").toString("base64")}`;

  const repoWith = (receiptData: string) => ({
    findOne: vi.fn().mockResolvedValue({
      id: RECORD_ID,
      receiptFilename: "receipt.pdf",
      receiptMimeType: "application/pdf",
      receiptKey: null,
      receiptData,
    }),
    createQueryBuilder: vi.fn(),
  });

  it("serves an encrypted legacy receipt and writes nothing back", async () => {
    const repo = repoWith(encryptReceiptData(pdfDataUrl, RECORD_ID));
    const service = new TaxService(repo as never, noAccounts(), ...receiptStoreDeps());
    const file = await service.readReceipt("u1", RECORD_ID);
    expect(file.type).toBe("application/pdf");
    expect(file.bytes.toString("latin1")).toBe("%PDF-1.4\n");
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("serves a legacy plaintext receipt and writes nothing back (the move job encrypts it)", async () => {
    const repo = repoWith(pdfDataUrl);
    const service = new TaxService(repo as never, noAccounts(), ...receiptStoreDeps());
    await expect(service.readReceipt("u1", RECORD_ID)).resolves.toMatchObject({
      type: "application/pdf",
      filename: "receipt.pdf",
    });
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("is a 404 for legacy data that fails the receipt rules or another record's ciphertext", async () => {
    const service = new TaxService(
      repoWith("data:application/pdf;base64,AAAA") as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    await expect(service.readReceipt("u1", RECORD_ID)).rejects.toBeInstanceOf(NotFoundException);
    const swapped = new TaxService(
      repoWith(encryptReceiptData(pdfDataUrl, "another-record")) as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    await expect(swapped.readReceipt("u1", RECORD_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe("TaxService.readReceipt from object storage", () => {
  const RECORD_ID = "00000000-0000-4000-8000-0000000000aa";
  const KEY = `receipts/${"ab".repeat(16)}`;
  const PDF = Buffer.from("%PDF-1.7\nbody");

  const serviceWith = async (sealed: Uint8Array | null, receiptFilename = "rent.pdf") => {
    const store = new InMemoryReceiptObjectStore();
    if (sealed) {
      await store.put(KEY, sealed);
    }
    const repo = {
      findOne: vi.fn().mockResolvedValue({
        id: RECORD_ID,
        receiptFilename,
        receiptMimeType: "application/pdf",
        receiptKey: KEY,
        receiptData: null,
      }),
    };
    return {
      repo,
      store,
      service: new TaxService(repo as never, noAccounts(), ...receiptStoreDeps(store)),
    };
  };

  it("decrypts the object for its record and sniffs its type", async () => {
    const { service, repo } = await serviceWith(encryptReceiptBytes(PDF, RECORD_ID));
    const file = await service.readReceipt("u1", RECORD_ID);
    expect(file).toEqual({ bytes: PDF, type: "application/pdf", filename: "rent.pdf" });
    // Scoped to the caller, and the select:false key is asked for explicitly.
    expect(repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: RECORD_ID, userId: "u1" },
        select: expect.objectContaining({ receiptKey: true }),
      }),
    );
  });

  it("is a 404 for a missing object, another record's object or bytes of no allowed type", async () => {
    await expect((await serviceWith(null)).service.readReceipt("u1", RECORD_ID)).rejects.toThrow(
      NotFoundException,
    );
    const other = encryptReceiptBytes(PDF, "another-record");
    await expect((await serviceWith(other)).service.readReceipt("u1", RECORD_ID)).rejects.toThrow(
      NotFoundException,
    );
    const html = encryptReceiptBytes(Buffer.from("<html>"), RECORD_ID);
    await expect((await serviceWith(html)).service.readReceipt("u1", RECORD_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it("is a 503, not a 404, when the bucket fails or times out", async () => {
    const { service, store } = await serviceWith(encryptReceiptBytes(PDF, RECORD_ID));
    store.get = async () => {
      throw new Error("bucket down");
    };
    await expect(service.readReceipt("u1", RECORD_ID)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

/** One upload as the controller hands it over. */
const upload = (body: unknown, contentType: string, filenameHeader?: string) => ({
  body,
  contentType,
  filenameHeader,
  expected: undefined,
});

describe("TaxService.uploadReceipt", () => {
  const RECORD_ID = "00000000-0000-4000-8000-0000000000aa";
  const PDF = Buffer.from("%PDF-1.7\nreceipt");
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  /** A JPEG or PDF of exactly `n` bytes. */
  const image = (n: number) => Buffer.concat([JPEG, Buffer.alloc(n - JPEG.length)]);
  const pdf = (n: number) => Buffer.concat([PDF, Buffer.alloc(n - PDF.length)]);

  /** A manager whose SQL is answered by hand: the allowance sum and the queue writes. */
  const harness = (
    options: {
      exists?: boolean;
      used?: number;
      saveFails?: boolean;
      claimLost?: boolean;
      planService?: PlanService;
    } = {},
  ) => {
    const store = new InMemoryReceiptObjectStore();
    const cleanup = new CountingReceiptCleanup();
    const sql: Array<{ text: string; params: Array<unknown> }> = [];
    const row: Partial<TaxRecord> = { id: RECORD_ID, userId: "u1", receiptKey: null };
    const query = vi.fn(async (text: string, params: Array<unknown> = []) => {
      sql.push({ text, params });
      if (text.includes('DELETE FROM "receipt_object_deletions"')) {
        // pg answers DELETE ... RETURNING through TypeORM as [rows, affected].
        return options.claimLost ? [[], 0] : [[{ object_key: params[0] }], 1];
      }
      return text.includes("SUM(") ? [{ used: String(options.used ?? 0) }] : [];
    });
    const records = {
      findOne: vi.fn(async (find: { lock?: unknown }) => {
        if (find.lock) {
          sql.push({ text: "row lock", params: [] });
        }
        return { ...row };
      }),
      // The If-Match claim (claimVersion): a conditional UPDATE that always matches here.
      createQueryBuilder: () => {
        const builder = {
          update: () => builder,
          set: () => builder,
          where: () => builder,
          execute: async () => {
            sql.push({ text: "version claim", params: [] });
            return { affected: 1 };
          },
        };
        return builder;
      },
      update: vi.fn(async (_where: unknown, set: Partial<TaxRecord>) => {
        if (options.saveFails) {
          throw new Error("save failed");
        }
        Object.assign(row, set);
      }),
    };
    const em = {
      query,
      getRepository: (entity: unknown) => {
        expect(entity).toBe(TaxRecord);
        return records;
      },
    };
    const manager = {
      query,
      transaction: vi.fn(async <T>(work: (m: typeof em) => Promise<T>) => work(em)),
    };
    const repo = { manager, exists: vi.fn(async () => options.exists ?? true) };
    const service = new TaxService(
      repo as never,
      noAccounts(),
      ...receiptStoreDeps(store, cleanup, options.planService),
    );
    const reservation = () =>
      sql.find((q) => q.text.includes('INSERT INTO "receipt_object_deletions"'))?.params ?? [];
    const reservedKey = () => String(reservation()[0]);
    const claims = () =>
      sql.filter((q) => q.text.includes('DELETE FROM "receipt_object_deletions"'));
    return { service, store, cleanup, sql, row, manager, reservation, reservedKey, claims };
  };
  it("stores the file encrypted under a new opaque key and saves key, size, type and name", async () => {
    const h = harness();
    await h.service.uploadReceipt(
      "u1",
      RECORD_ID,
      upload(PDF, "application/pdf", encodeURIComponent("Rent, May (1).pdf")),
    );
    const key = h.reservedKey();
    expect(key).toMatch(/^receipts\/[0-9a-f]{32}$/);
    expect(key).not.toContain("u1");
    // What the save wrote on the row, including first-attachment timestamp.
    expect(h.row).toMatchObject({
      receiptKey: key,
      receiptSize: PDF.length,
      receiptMimeType: "application/pdf",
      receiptFilename: "Rent, May (1).pdf",
      receiptData: null,
      receiptAttachedAt: expect.any(Date),
    });
    const sealed = h.store.objects.get(key);
    expect(sealed?.length).toBe(PDF.length + 31);
    expect(decryptReceiptBytes(sealed ?? new Uint8Array(), RECORD_ID)).toEqual(PDF);
    // The save claims the key (its queue entry, exactly as reserved, goes) in the same transaction.
    expect(h.claims().map((q) => q.params)).toEqual([h.reservation()]);
    expect(h.claims()[0]?.text).toMatch(/"due_at" = \$2\s+RETURNING/);
    // The upload waits its turn behind the user's other uploads.
    expect(h.sql.some((q) => q.text.includes("pg_advisory_xact_lock"))).toBe(true);
    expect(h.cleanup.kicks).toBe(0);
  });

  it.each([
    ["with If-Match", new Date("2026-05-01T10:00:00.000Z"), ["version claim", "row lock"]],
    ["without If-Match", undefined, ["row lock"]],
  ])(
    "takes the user's upload lock before it claims the record row, %s",
    async (_, expected, rowSteps) => {
      const h = harness();
      await h.service.uploadReceipt("u1", RECORD_ID, {
        ...upload(PDF, "application/pdf"),
        expected,
      });
      const steps = h.sql
        .map((q) => q.text)
        .filter(
          (t) => t.includes("pg_advisory_xact_lock") || t.endsWith("claim") || t === "row lock",
        )
        .map((t) => (t.includes("pg_advisory_xact_lock") ? "upload lock" : t));
      expect(steps).toEqual(["upload lock", ...rowSteps]);
    },
  );

  it("names a file sent without a name after its type", async () => {
    const h = harness();
    await h.service.uploadReceipt("u1", RECORD_ID, upload(JPEG, "image/jpeg"));
    expect(h.row.receiptFilename).toBe("receipt.jpg");
  });

  describe("Google Drive link", () => {
    const DRIVE_ID = "1AbC-dEf_GhIjKlMnOpQrStUvWxYz0123";

    it("saves the Drive file id sent with a file picked from Drive", async () => {
      const h = harness();
      await h.service.uploadReceipt("u1", RECORD_ID, {
        ...upload(PDF, "application/pdf"),
        driveFileIdHeader: DRIVE_ID,
      });
      expect(h.row.receiptDriveFileId).toBe(DRIVE_ID);
      expect(h.row.receiptKey).toBe(h.reservedKey());
    });

    it("clears an earlier Drive link when a file from the device replaces the receipt", async () => {
      const h = harness();
      h.row.receiptDriveFileId = DRIVE_ID;
      await h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf"));
      expect(h.row.receiptDriveFileId).toBeNull();
    });

    it("takes an id on the shortest and longest edge", async () => {
      for (const id of ["a".repeat(10), "b".repeat(128)]) {
        const h = harness();
        await h.service.uploadReceipt("u1", RECORD_ID, {
          ...upload(PDF, "application/pdf"),
          driveFileIdHeader: id,
        });
        expect(h.row.receiptDriveFileId).toBe(id);
      }
    });

    it.each([
      ["too short", "a".repeat(9)],
      ["too long", "b".repeat(129)],
      ["a URL", "https://drive.google.com/file/d/1AbCdEfGhIj/view"],
      ["a path", "../../receipts/abcdefghij"],
      ["markup", '"><img src=x onerror=alert(1)>'],
      ["a repeated header", [DRIVE_ID, DRIVE_ID]],
    ])("refuses %s as a Drive id before any write", async (_, header) => {
      const h = harness();
      await expect(
        h.service.uploadReceipt("u1", RECORD_ID, {
          ...upload(PDF, "application/pdf"),
          driveFileIdHeader: header,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(h.store.objects.size).toBe(0);
      expect(h.sql).toEqual([]);
    });
  });

  it("refuses a wrong type, an empty file, bytes of another type and a bad name before any write", async () => {
    const h = harness();
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "image/svg+xml")),
    ).rejects.toMatchObject({ status: 415 });
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload({}, "application/pdf")),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(JPEG, "application/pdf")),
    ).rejects.toMatchObject({ status: 415 });
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf", "a%2Fb.pdf")),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf", "%E0%A4%A")),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.sql).toEqual([]);
    expect(h.store.objects.size).toBe(0);
  });

  it("holds an image to 2 MiB and a PDF to 4 MiB, on the edge", async () => {
    // 2 MiB is 2,097,152 bytes; 4 MiB is 4,194,304.
    const ok = harness();
    await ok.service.uploadReceipt("u1", RECORD_ID, upload(image(2_097_152), "image/jpeg"));
    expect(ok.row.receiptSize).toBe(2_097_152);
    await ok.service.uploadReceipt("u1", RECORD_ID, upload(pdf(4_194_304), "application/pdf"));
    expect(ok.row.receiptSize).toBe(4_194_304);
    const big = harness();
    await expect(
      big.service.uploadReceipt("u1", RECORD_ID, upload(image(2_097_153), "image/jpeg")),
    ).rejects.toMatchObject({ status: 413, response: { code: "receipt_too_large" } });
    await expect(
      big.service.uploadReceipt("u1", RECORD_ID, upload(pdf(4_194_305), "application/pdf")),
    ).rejects.toMatchObject({ status: 413, response: { code: "receipt_too_large" } });
    expect(big.store.objects.size).toBe(0);
  });

  it("refuses past the allowance before uploading, and allows a file that fills it exactly", async () => {
    // 250 MiB is 262,144,000 bytes; the PDF is PDF.length bytes.
    const full = harness({ used: 262_144_000 - PDF.length + 1 });
    await expect(
      full.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf")),
    ).rejects.toMatchObject({ status: 409, response: { code: "receipt_allowance_full" } });
    expect(full.store.objects.size).toBe(0);
    // The record's own receipt is left out of the sum: it is the one being replaced.
    const sum = full.sql.find((q) => q.text.includes("SUM("));
    expect(sum?.params).toEqual(["u1", RECORD_ID]);
    const exact = harness({ used: 262_144_000 - PDF.length });
    await exact.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf"));
    expect(exact.row.receiptSize).toBe(PDF.length);
  });

  it("is a 404 for another user's record or a missing one, before any write", async () => {
    const h = harness({ exists: false });
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf")),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(h.store.objects.size).toBe(0);
  });

  it("queues the object for deletion now and kicks the clean-up when the save fails", async () => {
    const h = harness({ saveFails: true });
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf")),
    ).rejects.toThrow("save failed");
    const key = h.reservedKey();
    const abandon = h.sql.find((q) => q.text.includes('SET "due_at" = now()'));
    expect(abandon?.params).toEqual([key]);
    expect(h.claims()).toEqual([]);
    expect(h.cleanup.kicks).toBe(1);
  });

  it("answers 503 and abandons the upload when its queue entry is gone at the claim", async () => {
    const h = harness({ claimLost: true });
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf")),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    const abandon = h.sql.find((q) => q.text.includes('SET "due_at" = now()'));
    expect(abandon?.params).toEqual([h.reservedKey()]);
    expect(h.cleanup.kicks).toBe(1);
  });

  it("kicks the clean-up when the upload replaced a receipt object and preserves receiptAttachedAt", async () => {
    const h = harness();
    const originalAttachedAt = new Date("2026-05-10T09:00:00.000Z");
    h.row.receiptKey = `receipts/${"cd".repeat(16)}`;
    h.row.receiptAttachedAt = originalAttachedAt;
    await h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf"));
    expect(h.cleanup.kicks).toBe(1);
    expect(h.row.receiptAttachedAt).toEqual(originalAttachedAt);
  });

  it("preserves receiptAttachedAt when replacing a legacy receiptData attachment", async () => {
    const h = harness();
    const originalAttachedAt = new Date("2026-05-11T09:00:00.000Z");
    h.row.receiptData = "v1:iv:tag:ct";
    h.row.receiptAttachedAt = originalAttachedAt;
    await h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf"));
    expect(h.row.receiptAttachedAt).toEqual(originalAttachedAt);
  });

  it("refuses uploadReceipt before storing an object when receipts_per_tax_year limit is hit", async () => {
    const assertWithinLimit = vi
      .fn()
      .mockRejectedValue(
        new ForbiddenException({ code: "plan_limit_reached", limit: "receipts_per_tax_year" }),
      );
    const h = harness({ planService: allowAllPlanService({ assertWithinLimit }) });
    await expect(
      h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf")),
    ).rejects.toThrow(ForbiddenException);
    expect(assertWithinLimit).toHaveBeenCalledWith(
      "u1",
      "receipts_per_tax_year",
      expect.objectContaining({ manager: h.manager, receiptOn: RECORD_ID }),
    );
    expect(h.store.objects.size).toBe(0);
    expect(h.reservation()).toEqual([]);
  });

  it("re-checks receipts_per_tax_year inside the save transaction", async () => {
    const assertWithinLimit = vi.fn().mockResolvedValue(undefined);
    const h = harness({ planService: allowAllPlanService({ assertWithinLimit }) });
    await h.service.uploadReceipt("u1", RECORD_ID, upload(PDF, "application/pdf"));
    expect(assertWithinLimit).toHaveBeenCalledTimes(2);
    expect(assertWithinLimit).toHaveBeenNthCalledWith(
      2,
      "u1",
      "receipts_per_tax_year",
      expect.objectContaining({ receiptOn: RECORD_ID, manager: expect.anything() }),
    );
  });
});

describe("TaxService finance costs brought forward records", () => {
  const bf = {
    type: "expense",
    source: "rental",
    category: "finance_costs_brought_forward",
    name: "Brought forward",
    amount: 1570,
    frequency: "annual",
    date: "2026-06-06",
  };

  it("refuses one that is not a yearly rental expense, even with the contract check off", async () => {
    const service = new TaxService(
      createInMemoryRepository() as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    await expect(
      service.createRecord("u1", { ...bf, frequency: "monthly" } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createRecord("u1", { ...bf, source: "self-employed" } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("checks an update on the merged record, not only the fields sent", async () => {
    const service = new TaxService(
      createInMemoryRepository() as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    const created = await service.createRecord("u1", bf as never);
    // Each change alone looks harmless; on this record it would make it an income or monthly.
    await expect(
      service.updateRecord("u1", created.id, { type: "income" } as never, undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateRecord("u1", created.id, { frequency: "monthly" } as never, undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    // An ordinary change still works.
    await expect(
      service.updateRecord("u1", created.id, { amount: 1000 }, undefined),
    ).resolves.toMatchObject({ amount: 1000 });
  });
});

const categoryIssue = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => null,
    (error: unknown) => error,
  );
  expect(error).toBeInstanceOf(BadRequestException);
  return (error as BadRequestException).getResponse();
};

describe("TaxService known categories (one list per source, from the engine)", () => {
  const rent = {
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Rent from the flat",
    amount: 1150,
    frequency: "monthly",
    date: "2026-04-06",
  };
  /** A row saved before the list existed, with a category no list holds. */
  const legacyRow = async (service: TaxService, repository: { save: (r: object) => unknown }) => {
    await repository.save({ ...rent, id: "legacy-1", userId: "u1", category: "Rent" });
    return service;
  };

  it("refuses an unknown category on create with a 400 on the category field, contract check off", async () => {
    const service = new TaxService(
      createInMemoryRepository() as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    const response = await categoryIssue(
      service.createRecord("u1", { ...rent, category: "Rent" } as never),
    );
    expect(response).toMatchObject({
      code: "validation_failed",
      issues: [{ path: "body.category", code: "custom" }],
    });
  });

  it("refuses a known category under the wrong source", async () => {
    const service = new TaxService(
      createInMemoryRepository() as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    await categoryIssue(service.createRecord("u1", { ...rent, source: "savings" } as never));
  });

  it("refuses a bulk request with one unknown category before opening a transaction", async () => {
    const { service, transaction } = managedService();
    await categoryIssue(
      service.createBulk("u1", { records: [rent, { ...rent, category: "Repairs" }] } as never),
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it("keeps a stored row with an unlisted category readable, editable and deletable", async () => {
    const repository = createInMemoryRepository();
    const service = await legacyRow(
      new TaxService(repository as never, noAccounts(), ...receiptStoreDeps()),
      repository as never,
    );
    await expect(service.getRecord("u1", "legacy-1")).resolves.toMatchObject({ category: "Rent" });
    // A change that does not touch the category or source is saved; the category is kept.
    await expect(
      service.updateRecord("u1", "legacy-1", { name: "Flat rent" }, undefined),
    ).resolves.toMatchObject({ name: "Flat rent", category: "Rent" });
    await expect(service.deleteRecord("u1", "legacy-1")).resolves.toEqual({ success: true });
  });

  it("fails an edit of that row only on the category field while it stays unlisted", async () => {
    const repository = createInMemoryRepository();
    const service = await legacyRow(
      new TaxService(repository as never, noAccounts(), ...receiptStoreDeps()),
      repository as never,
    );
    // The edit form sends the whole record back, category included.
    const response = await categoryIssue(
      service.updateRecord(
        "u1",
        "legacy-1",
        { ...rent, category: "Rent", name: "Flat rent" } as never,
        undefined,
      ),
    );
    expect(response).toMatchObject({ issues: [{ path: "body.category" }] });
    // Choosing a listed category fixes it.
    await expect(
      service.updateRecord("u1", "legacy-1", { ...rent, name: "Flat rent" } as never, undefined),
    ).resolves.toMatchObject({ category: "rental_income" });
  });

  it("checks a source change against the stored category, on the merged record", async () => {
    const service = new TaxService(
      createInMemoryRepository() as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    const created = await service.createRecord("u1", rent as never);
    const response = await categoryIssue(
      service.updateRecord("u1", created.id, { source: "savings" } as never, undefined),
    );
    expect(response).toMatchObject({ issues: [{ path: "body.category" }] });
  });
});

describe("TaxService stores the category trimmed (contract check off)", () => {
  it("saves a padded listed category without the spaces, so the engine counts it", async () => {
    const service = new TaxService(
      createInMemoryRepository() as never,
      noAccounts(),
      ...receiptStoreDeps(),
    );
    const created = await service.createRecord("u1", {
      type: "expense",
      source: "rental",
      category: " repairs_maintenance ",
      name: "Boiler",
      amount: 300,
      date: "2026-06-01",
    } as never);
    expect(created.category).toBe("repairs_maintenance");
  });
});

const refusal = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (error: unknown) => error,
  );
  expect(error).toBeInstanceOf(BadRequestException);
  expect((error as BadRequestException).getResponse()).toEqual({
    code: "validation_failed",
    message: "Request failed validation",
    issues: [
      {
        path: "body.accountId",
        code: "custom",
        message: "Choose one of your accounts that fits this income source",
      },
    ],
  });
};

describe("TaxService account links (slice 7)", () => {
  const RENTAL = "00000000-0000-4000-8000-0000000000a1";
  const BTL = "00000000-0000-4000-8000-0000000000a2";
  const SAVER = "00000000-0000-4000-8000-0000000000a3";
  const ISA = "00000000-0000-4000-8000-0000000000a4";
  const HOME = "00000000-0000-4000-8000-0000000000a5";
  const CURRENT = "00000000-0000-4000-8000-0000000000a6";
  const SIPP = "00000000-0000-4000-8000-0000000000a7";
  const THEIRS = "00000000-0000-4000-8000-0000000000b1";
  const MISSING = "00000000-0000-4000-8000-0000000000ff";

  const accounts = () =>
    fakeRepository([
      accountRow({ id: RENTAL, userId: "u1", type: "Property", accountSubtype: "rental" }),
      accountRow({ id: BTL, userId: "u1", type: "Mortgage", accountSubtype: "btl_mortgage" }),
      accountRow({ id: SAVER, userId: "u1", type: "Saving", accountSubtype: "easy_access" }),
      accountRow({
        id: ISA,
        userId: "u1",
        type: "Investment",
        accountSubtype: "stocks_and_shares_isa",
      }),
      accountRow({ id: HOME, userId: "u1", type: "Property", accountSubtype: "home" }),
      accountRow({ id: CURRENT, userId: "u1", type: "Current", accountSubtype: null }),
      accountRow({ id: SIPP, userId: "u1", type: "Pension", accountSubtype: "sipp" }),
      accountRow({ id: THEIRS, userId: "u2", type: "Property", accountSubtype: "rental" }),
    ]);

  const setup = () => {
    const records = createInMemoryRepository();
    const service = new TaxService(records as never, accounts(), ...receiptStoreDeps());
    return { records, service };
  };

  const rent = {
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Flat rent",
    amount: 1200,
    date: "2026-05-01",
  };
  const interest = {
    type: "income",
    source: "savings",
    category: "savings_interest",
    name: "Interest",
    amount: 120,
    date: "2026-05-01",
  };

  it("links a rental record to the user's rental Property or a Mortgage", async () => {
    const { service } = setup();
    const onProperty = await service.createRecord("u1", { ...rent, accountId: RENTAL } as never);
    expect(onProperty.accountId).toBe(RENTAL);
    const onMortgage = await service.createRecord("u1", {
      ...rent,
      type: "expense",
      category: "mortgage_interest",
      accountId: BTL,
    } as never);
    expect(onMortgage.accountId).toBe(BTL);
  });

  it("links a pension payment to a pension account, and nothing else to one", async () => {
    const { service } = setup();
    const payment = {
      type: "expense" as const,
      source: "savings" as const,
      category: "personal_pension",
      name: "SIPP",
      amount: 800,
      date: "2026-05-01",
    };
    const created = await service.createRecord("u1", { ...payment, accountId: SIPP });
    expect(created.accountId).toBe(SIPP);
    await refusal(service.createRecord("u1", { ...payment, accountId: SAVER }));
    await refusal(
      service.createRecord("u1", {
        ...payment,
        category: "savings_interest",
        type: "income",
        accountId: SIPP,
      }),
    );
    // A new category alone can stop the link fitting.
    await refusal(
      service.updateRecord("u1", created.id, { category: "investment_fees" }, undefined),
    );
    // A pension payment is money out, so turning it into income is refused on the merged record.
    await expect(
      service.updateRecord("u1", created.id, { type: "income" }, undefined),
    ).rejects.toThrow(BadRequestException);
  });

  it("links a savings record to a savings or investment account, ISA included", async () => {
    const { service } = setup();
    expect(
      (await service.createRecord("u1", { ...interest, accountId: SAVER } as never)).accountId,
    ).toBe(SAVER);
    expect(
      (await service.createRecord("u1", { ...interest, accountId: ISA } as never)).accountId,
    ).toBe(ISA);
  });

  it("returns accountId null when no account is given", async () => {
    const { service } = setup();
    expect((await service.createRecord("u1", rent as never)).accountId).toBeNull();
  });

  it("refuses another user's account and a missing id with the same 400", async () => {
    const { service, records } = setup();
    await refusal(service.createRecord("u1", { ...rent, accountId: THEIRS } as never));
    await refusal(service.createRecord("u1", { ...rent, accountId: MISSING } as never));
    await refusal(service.createRecord("u1", { ...rent, accountId: "not-a-uuid" } as never));
    expect(records.rows).toHaveLength(0);
  });

  it("refuses an account whose type does not fit the source", async () => {
    const { service } = setup();
    await refusal(service.createRecord("u1", { ...rent, accountId: HOME } as never));
    await refusal(service.createRecord("u1", { ...rent, accountId: SAVER } as never));
    await refusal(service.createRecord("u1", { ...interest, accountId: RENTAL } as never));
    await refusal(service.createRecord("u1", { ...interest, accountId: CURRENT } as never));
  });

  it("refuses any account on a PAYE or self-employed record", async () => {
    const { service } = setup();
    await refusal(
      service.createRecord("u1", { ...base, date: "2026-05-01", accountId: SAVER } as never),
    );
    await refusal(
      service.createRecord("u1", {
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Invoices",
        amount: 500,
        date: "2026-05-01",
        accountId: RENTAL,
      } as never),
    );
  });

  it("checks every record of a bulk create before opening the transaction", async () => {
    const records = createInMemoryRepository();
    const transaction = vi.fn();
    Object.assign(records, { manager: { transaction } });
    const service = new TaxService(records as never, accounts(), ...receiptStoreDeps());
    await refusal(
      service.createBulk("u1", {
        records: [
          { ...rent, accountId: RENTAL },
          { ...rent, accountId: THEIRS },
        ],
      } as never),
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it("clears the link with null on update", async () => {
    const { service } = setup();
    const created = await service.createRecord("u1", { ...rent, accountId: RENTAL } as never);
    const updated = await service.updateRecord("u1", created.id, { accountId: null }, undefined);
    expect(updated.accountId).toBeNull();
  });

  it("links and refuses on update, checking the merged record", async () => {
    const { service } = setup();
    const created = await service.createRecord("u1", rent as never);
    const linked = await service.updateRecord("u1", created.id, { accountId: BTL }, undefined);
    expect(linked.accountId).toBe(BTL);
    await refusal(service.updateRecord("u1", created.id, { accountId: THEIRS }, undefined));
    // Moving a linked rental record to self-employed would leave it pointing at a mortgage.
    await refusal(
      service.updateRecord(
        "u1",
        created.id,
        { source: "self-employed", category: "self_employed_income" } as never,
        undefined,
      ),
    );
    // With the link cleared in the same request, the move is fine.
    const moved = await service.updateRecord(
      "u1",
      created.id,
      { source: "self-employed", category: "self_employed_income", accountId: null } as never,
      undefined,
    );
    expect(moved).toMatchObject({ source: "self-employed", accountId: null });
  });
});

describe("TaxService when the linked account goes between the check and the save", () => {
  it("answers with the same 400 as any other refused link, not a 500", async () => {
    const ACCOUNT = "00000000-0000-4000-8000-0000000000c1";
    const records = createInMemoryRepository();
    // The account is deleted after the check: the database's composite foreign key refuses.
    const fkError = Object.assign(new Error("insert or update violates foreign key"), {
      code: "23503",
      constraint: "FK_tax_records_account",
    });
    vi.spyOn(records, "save").mockRejectedValue(fkError);
    const accounts = fakeRepository([
      accountRow({ id: ACCOUNT, userId: "u1", type: "Property", accountSubtype: "rental" }),
    ]);
    const service = new TaxService(records as never, accounts, ...receiptStoreDeps());
    const error = await service
      .createRecord("u1", {
        type: "income",
        source: "rental",
        category: "rental_income",
        name: "Rent",
        amount: 1000,
        date: "2026-06-01",
        accountId: ACCOUNT,
      } as never)
      .catch((error: unknown) => error);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      issues: [{ path: "body.accountId" }],
    });
  });
});

const service = (outside = createInMemoryRepository()) =>
  new TaxService(outside as never, noAccounts(), ...receiptStoreDeps());

describe("TaxService input checks before anything is written", () => {
  const CAP_ID = "00000000-0000-4000-8000-000000000001";

  it("refuses a date with anything before or after YYYY-MM-DD", async () => {
    // Postgres would 500 on these; the service answers 400 first.
    for (const date of ["2026-05-01junk", "x2026-05-01", "2026-05-01T00:00:00Z"]) {
      await expect(
        service().createRecord("u1", { ...base, frequency: "monthly", date } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it("refuses a cap id with anything before or after the uuid", async () => {
    const { outside, transaction } = withManager();
    for (const id of [`${CAP_ID}x`, `x${CAP_ID}`]) {
      await expect(
        service(outside).createBulk("u1", {
          records: [],
          capPreviousRecordIds: [{ id, endDate: "2026-04-05" }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(transaction).not.toHaveBeenCalled();
  });

  it("refuses a cap end date that is not a real calendar date", async () => {
    const { outside, transaction } = withManager();
    await expect(
      service(outside).createBulk("u1", {
        records: [],
        capPreviousRecordIds: [{ id: CAP_ID, endDate: "2026-02-30" }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("refuses more caps than the bulk limit, each one valid on its own", async () => {
    const { outside, transaction } = withManager();
    // One over the limit; the ids are distinct valid uuids, so only the count can refuse them.
    const caps = Array.from({ length: MAX_BULK_TAX_RECORDS + 1 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}`,
      endDate: "2026-04-05",
    }));
    await expect(
      service(outside).createBulk("u1", { records: [], capPreviousRecordIds: caps }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("writes nothing for a bulk body with neither records nor caps", async () => {
    const { outside, transaction } = withManager();
    await expect(service(outside).createBulk("u1", {} as never)).resolves.toEqual([]);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("refuses an account id that is not a uuid without looking it up", async () => {
    const accounts = noAccounts();
    const tax = new TaxService(
      createInMemoryRepository() as never,
      accounts,
      ...receiptStoreDeps(),
    );
    await expect(
      tax.createRecord("u1", {
        type: "income",
        source: "savings",
        category: "savings_interest",
        name: "Interest",
        amount: 120,
        date: "2026-05-01",
        accountId: "not-a-uuid",
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(accounts.findOne).not.toHaveBeenCalled();
  });
});

describe("TaxService refuses a receipt inside the JSON body", () => {
  const pdfDataUrl = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n").toString("base64")}`;
  const withReceipt = {
    ...base,
    frequency: "monthly",
    date: "2026-05-01",
    receiptFilename: "receipt.pdf",
    receiptData: pdfDataUrl,
  };
  const moved = { response: { code: "receipt_upload_moved" } };

  it("on a bulk create, before opening the transaction", async () => {
    const { service, transaction } = managedService();
    await expect(
      service.createBulk("u1", { records: [withReceipt as never] }),
    ).rejects.toMatchObject(moved);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("on a create and an update, writing nothing", async () => {
    const records = createInMemoryRepository([{ ...base, id: "rec-1", userId: "u1" }]);
    const service = new TaxService(records as never, noAccounts(), ...receiptStoreDeps());
    await expect(service.createRecord("u1", withReceipt as never)).rejects.toMatchObject(moved);
    await expect(
      service.updateRecord("u1", "rec-1", { receiptData: pdfDataUrl }, undefined),
    ).rejects.toMatchObject(moved);
    expect(records.rows).toHaveLength(1);
    expect(records.rows[0]).not.toHaveProperty("receiptData");
  });

  it("clears every receipt column when an update sends null", async () => {
    const records = createInMemoryRepository([
      {
        ...base,
        id: "rec-1",
        userId: "u1",
        receiptKey: `receipts/${"ab".repeat(16)}`,
        receiptSize: 10,
        receiptFilename: "a.pdf",
        receiptMimeType: "application/pdf",
        receiptDriveFileId: "1AbC-dEf_GhIjKlMnOpQrStUvWxYz0123",
      },
    ]);
    const service = new TaxService(records as never, noAccounts(), ...receiptStoreDeps());
    await service.updateRecord("u1", "rec-1", { receiptData: null }, undefined);
    expect(records.rows[0]).toMatchObject({
      receiptKey: null,
      receiptSize: null,
      receiptFilename: null,
      receiptMimeType: null,
      receiptDriveFileId: null,
      receiptData: null,
    });
  });
});

describe("TaxService errors from a failed save", () => {
  const ACCOUNT = "00000000-0000-4000-8000-0000000000c1";
  const rentalAccount = () =>
    fakeRepository([
      accountRow({ id: ACCOUNT, userId: "u1", type: "Property", accountSubtype: "rental" }),
    ]);
  const rent = {
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Rent",
    amount: 1000,
    date: "2026-06-01",
  };

  const failedCreate = async (err: unknown) => {
    const records = createInMemoryRepository();
    vi.spyOn(records, "save").mockRejectedValue(err as never);
    const service = new TaxService(records as never, rentalAccount(), ...receiptStoreDeps());
    return service.createRecord("u1", rent as never).catch((error: unknown) => error);
  };

  it("returns an error that is not the account foreign key unchanged", async () => {
    const plain = new Error("connection lost");
    expect(await failedCreate(plain)).toBe(plain);
    // The right code on another constraint is some other foreign key, not the account link.
    const otherKey = Object.assign(new Error("fk"), {
      driverError: { code: "23503", constraint: "FK_something_else" },
    });
    expect(await failedCreate(otherKey)).toBe(otherKey);
    // The account link's name under another code is not a foreign key failure.
    const notNull = Object.assign(new Error("not null"), {
      driverError: { code: "23502", constraint: "FK_tax_records_account" },
    });
    expect(await failedCreate(notNull)).toBe(notNull);
  });

  it("answers an update that loses its account before the save with the link 400", async () => {
    const records = createInMemoryRepository([{ ...rent, id: "rec-1", userId: "u1" }]);
    vi.spyOn(records, "save").mockRejectedValue(
      Object.assign(new Error("fk"), {
        code: "23503",
        constraint: "FK_tax_records_account",
      }) as never,
    );
    const service = new TaxService(records as never, rentalAccount(), ...receiptStoreDeps());
    const error = await service
      .updateRecord("u1", "rec-1", { accountId: ACCOUNT }, undefined)
      .catch((error: unknown) => error);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      issues: [{ path: "body.accountId" }],
    });
  });
});
