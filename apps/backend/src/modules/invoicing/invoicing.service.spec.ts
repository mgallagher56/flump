import { calculateUKTax, recordedTotalsForTaxYear } from "@flump/finance-engine";
import { INVOICE_REFUSALS } from "@flump/finance-engine/invoicing";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { PlanService } from "../../billing/plan.service";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { allowAllPlanService } from "../../testing/billingDeps";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { InvoicingController } from "./invoicing.controller";
import { INVOICE_RESTORE_REFUSALS, InvoicingService } from "./invoicing.service";

const OWNER_A = ["user", "01HZX3Q9V7C2M8N4P6R0S5T1WA"].join("_");
const OWNER_B = ["user", "01HZX3Q9V7C2M8N4P6R0S5T1WB"].join("_");
/** The controller reads only `req.user.id`, so a request is that and nothing more. */
const REQ_A = { user: { id: OWNER_A } } as never;
const REQ_B = { user: { id: OWNER_B } } as never;
const T0 = new Date("2026-11-21T10:00:00.000Z");
const T1 = new Date("2026-11-21T11:00:00.000Z");

type FindOpts = { where: Record<string, unknown>; lock?: { mode: string } };

// Use plain array filtering in listWorkLogs / listInvoices while keeping claimVersion working
const wrapForList = <T extends Record<string, unknown>>(repo: T): T =>
  new Proxy(repo, {
    get(target, prop, receiver) {
      if (prop === "createQueryBuilder") {
        const stack = new Error().stack ?? "";
        if (stack.includes("listWorkLogs") || stack.includes("listInvoices")) {
          return;
        }
      }
      return Reflect.get(target, prop, receiver);
    },
  });

const matchesWhere = <T extends Record<string, unknown>>(
  row: T,
  where: Record<string, unknown>,
): boolean =>
  Object.entries(where).every(([key, expected]) => {
    if (
      expected &&
      typeof expected === "object" &&
      "_type" in (expected as Record<string, unknown>) &&
      (expected as { _type?: string })._type === "in"
    ) {
      const values = (expected as unknown as { _value: Array<unknown> })._value;
      return values.includes(row[key]);
    }
    return row[key] === expected;
  });

function createInMemoryHarness(planService: PlanService = allowAllPlanService()) {
  const settingsRows: Array<InvoicingSettings> = [];
  const workLogRows: Array<WorkLogEntry> = [];
  const invoiceRows: Array<Invoice> = [];
  const taxRecordRows: Array<TaxRecord> = [];
  const rowLocks = new Map<string, Promise<void>>();
  let seq = 1;
  const nextUuid = () => `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`;

  const makeRepo = <T extends { id: string; userId: string; createdAt: Date; updatedAt: Date }>(
    target: unknown,
    store: Array<T>,
    copyOnRead = false,
  ) => {
    const repo = {
      target,
      findOne: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        // Invoices are read as a copy, as a database read is: a change is seen by other
        // transactions only once it is saved, so the race tests below see what Postgres would.
        const row = store.find((r) => matchesWhere(r, where));
        if (!row) {
          return null;
        }
        return copyOnRead ? { ...row } : row;
      }),
      find: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        if (!where) {
          return [...store];
        }
        return store.filter((r) => matchesWhere(r, where));
      }),
      create: vi.fn((partial: Partial<T>) => ({
        ...partial,
        id: partial.id ?? nextUuid(),
        createdAt: partial.createdAt ?? T0,
        updatedAt: partial.updatedAt ?? T0,
      })),
      save: vi.fn(async (entity: T) => {
        const idx = store.findIndex((r) => r.id === entity.id);
        const saved = {
          ...entity,
          id: entity.id ?? nextUuid(),
          createdAt: entity.createdAt ?? T0,
          updatedAt: entity.updatedAt ?? T0,
        };
        if (idx >= 0) {
          store[idx] = saved;
        } else {
          store.push(saved);
        }
        return saved;
      }),
      delete: vi.fn(async (where: Record<string, unknown>) => {
        const before = store.length;
        for (let i = store.length - 1; i >= 0; i--) {
          const item = store[i];
          if (item && matchesWhere(item, where)) {
            store.splice(i, 1);
          }
        }
        return { affected: before - store.length };
      }),
      createQueryBuilder: undefined as unknown,
      manager: {
        transaction: async <R>(
          cb: (em: {
            getRepository: (t: unknown) => unknown;
            createQueryBuilder: () => unknown;
            query: () => Promise<Array<unknown>>;
          }) => Promise<R>,
        ) => {
          // Models Postgres row locks: a findOne with pessimistic_write waits until any other
          // transaction holding that row's lock has finished, and holds it until this one ends.
          const held: Array<() => void> = [];
          const lockAware = <
            T extends { target: unknown; findOne: (opts: FindOpts) => Promise<unknown> },
          >(
            r: T,
          ) =>
            new Proxy(r, {
              get(target, prop, receiver) {
                if (prop !== "findOne") {
                  return Reflect.get(target, prop, receiver);
                }
                return async (opts: FindOpts) => {
                  if (opts.lock?.mode === "pessimistic_write") {
                    const key = `${(target.target as { name: string }).name}:${String(opts.where.id)}`;
                    while (rowLocks.has(key)) {
                      await rowLocks.get(key);
                    }
                    let release = () => {};
                    rowLocks.set(
                      key,
                      new Promise<void>((resolve) => {
                        release = () => {
                          rowLocks.delete(key);
                          resolve();
                        };
                      }),
                    );
                    held.push(release);
                  }
                  return target.findOne(opts);
                };
              },
            });
          try {
            return await cb({
              // INSERT ... ON CONFLICT DO NOTHING for the settings row createInvoice ensures.
              createQueryBuilder: () => ({
                insert: () => ({
                  into: (t: unknown) => ({
                    values: (values: Partial<InvoicingSettings>) => ({
                      orIgnore: () => ({
                        execute: async () => {
                          if (t !== InvoicingSettings) {
                            throw new Error("unexpected insert");
                          }
                          if (settingsRows.some((r) => r.userId === values.userId)) {
                            return {};
                          }
                          await settingsRepo.save(settingsRepo.create(values) as InvoicingSettings);
                          return {};
                        },
                      }),
                    }),
                  }),
                }),
              }),
              query: async () => [],
              getRepository: (t: unknown) => {
                if (t === InvoicingSettings) {
                  return lockAware(settingsRepo);
                }
                if (t === WorkLogEntry) {
                  return lockAware(workLogRepo);
                }
                if (t === Invoice) {
                  return lockAware(invoiceRepo);
                }
                if (t === TaxRecord) {
                  return lockAware(taxRecordRepo);
                }
                throw new Error(`Unknown entity ${String(t)}`);
              },
            });
          } finally {
            for (const release of held) {
              release();
            }
          }
        },
      },
    };

    // Support claimVersion's queryBuilder
    const attachClaimQb = () => ({
      update: () => {
        let whereParams: Record<string, unknown> = {};
        return {
          set: () => ({
            where: (_sql: string, params: Record<string, unknown>) => {
              whereParams = params;
              return {
                execute: async () => {
                  // Every key claimVersion was given (id and userId, or userId alone for the
                  // one settings row per user), as its WHERE does.
                  const { expectedVersion: _version, ...keys } = whereParams;
                  const row = store.find((r) => matchesWhere(r, keys));
                  if (!row) {
                    return { affected: 0 };
                  }
                  if (row.updatedAt.toISOString() === whereParams.expectedVersion) {
                    row.updatedAt = T1;
                    return { affected: 1 };
                  }
                  return { affected: 0 };
                },
              };
            },
          }),
        };
      },
      where: (_sql: string, params: Record<string, unknown>) => ({
        getCount: async () => store.filter((r) => matchesWhere(r, params)).length,
        andWhere: () => ({
          getExists: async () => store.some((r) => matchesWhere(r, params) && "receiptKey" in r),
        }),
      }),
    });

    // Only used by claimVersion when called as createQueryBuilder() or createQueryBuilder("t")
    Object.defineProperty(repo, "createQueryBuilder", {
      value: (alias?: string) => {
        if (!alias || alias === "t") {
          return attachClaimQb();
        }
        throw new Error("Keyset query builder not used in memory repo");
      },
    });

    return repo;
  };

  const settingsRepo = makeRepo<InvoicingSettings>(InvoicingSettings, settingsRows);
  const workLogRepo = makeRepo<WorkLogEntry>(WorkLogEntry, workLogRows);
  const invoiceRepo = makeRepo<Invoice>(Invoice, invoiceRows, true);
  const taxRecordRepo = makeRepo<TaxRecord>(TaxRecord, taxRecordRows);

  const service = new InvoicingService(
    settingsRepo as never,
    wrapForList(workLogRepo) as never,
    wrapForList(invoiceRepo) as never,
    planService,
  );
  const controller = new InvoicingController(service, ALL_AREAS_ON);

  return { service, controller, settingsRows, workLogRows, invoiceRows, taxRecordRows };
}

/** Issued 20 March 2026 for 4 h x £50 = £200, paid 30 March 2026 (tax year 2025/26). */
const paidInvoice = async (addToSelfAssessment = true) => {
  vi.useFakeTimers({ now: new Date("2026-05-01T12:00:00.000Z"), toFake: ["Date"] });
  const harness = createInMemoryHarness();
  const { controller } = harness;
  const { entry } = await controller.createWorkLog(REQ_A, {
    date: "2026-03-02",
    description: "Design",
    hoursWorked: 4,
    hourlyRate: 50,
  });
  const { invoice } = await controller.createInvoice(REQ_A, {
    workLogEntryIds: [entry.id],
    clientName: "Client X",
    issueDate: "2026-03-20",
    vatRatePct: 20,
  });
  await controller.issueInvoice(REQ_A, invoice.id);
  const paid = await controller.markInvoicePaid(REQ_A, invoice.id, {
    paidDate: "2026-03-30",
    addToSelfAssessment,
  });
  return { ...harness, paid: paid.invoice };
};

/** Self-employed income of a tax year, as the Self Assessment engine counts it. */
const selfEmployedIncome = (records: ReadonlyArray<TaxRecord>, taxYear: string) =>
  recordedTotalsForTaxYear(records, taxYear, "self-employed").income;

const draftFor = async (
  controller: InvoicingController,
  invoiceNumber?: string,
  req: typeof REQ_A = REQ_A,
) => {
  const { entry } = await controller.createWorkLog(req, {
    date: "2026-11-01",
    description: "Task",
    hoursWorked: 1,
    hourlyRate: 40,
  });
  const { invoice } = await controller.createInvoice(req, {
    workLogEntryIds: [entry.id],
    clientName: "Client X",
    issueDate: "2026-11-15",
    ...(invoiceNumber !== undefined && { invoiceNumber }),
  });
  return invoice;
};

const voidedInvoice = async () => {
  const harness = createInMemoryHarness();
  const { controller } = harness;
  const log = async (date: string, description: string, hoursWorked: number, notes?: string) =>
    controller.createWorkLog(REQ_A, { date, description, hoursWorked, hourlyRate: 60, notes });
  const later = (await log("2026-11-05", "Review", 1.5)).entry;
  const earlier = (await log("2026-11-02", "Design", 2, "Two rounds")).entry;
  const { invoice } = await controller.createInvoice(REQ_A, {
    workLogEntryIds: [later.id, earlier.id],
    clientName: "Client X",
    issueDate: "2026-11-15",
  });
  const result = await controller.voidInvoice(REQ_A, invoice.id);
  return { ...harness, invoice: result.invoice, earlier };
};

describe("InvoicingService & InvoicingController (E37 S1)", () => {
  it("returns default unsaved settings and updates settings with If-Match optimistic concurrency", async () => {
    const { controller } = createInMemoryHarness();
    const req = REQ_A;

    const initial = await controller.getSettings(req);
    expect(initial.settings).toEqual({
      id: null,
      defaultHourlyRate: null,
      businessName: null,
      businessAddress: null,
      businessEmail: null,
      vatNumber: null,
      invoicePrefix: "INV-",
      nextInvoiceSequence: 1,
      defaultPaymentTermsDays: 30,
      createdAt: null,
      updatedAt: null,
    });

    // Stale If-Match when no row exists yet throws 412 Precondition Failed
    await expect(
      controller.updateSettings(req, { defaultHourlyRate: 80 }, `"${T0.toISOString()}"`),
    ).rejects.toBeInstanceOf(PreconditionFailedException);

    // First save without If-Match creates the row
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k] = v;
      },
    } as never;

    const saved = await controller.updateSettings(
      req,
      {
        defaultHourlyRate: 85,
        businessName: "Studio North Ltd",
        vatNumber: "GB123456789",
        invoicePrefix: "SN-",
        defaultPaymentTermsDays: 14,
      },
      undefined,
      res,
    );
    expect(saved.settings.defaultHourlyRate).toBe(85);
    expect(saved.settings.businessName).toBe("Studio North Ltd");
    expect(saved.settings.vatNumber).toBe("GB123456789");
    expect(saved.settings.invoicePrefix).toBe("SN-");
    expect(saved.settings.defaultPaymentTermsDays).toBe(14);
    expect(headers.ETag).toBe(`"${T0.toISOString()}"`);

    // Matching If-Match succeeds; mismatched If-Match throws 412
    await expect(
      controller.updateSettings(req, { defaultHourlyRate: 90 }, '"2026-01-01T00:00:00.000Z"'),
    ).rejects.toBeInstanceOf(PreconditionFailedException);

    const updated = await controller.updateSettings(
      req,
      { defaultHourlyRate: 95 },
      `"${T0.toISOString()}"`,
      res,
    );
    expect(updated.settings.defaultHourlyRate).toBe(95);
    expect(headers.ETag).toBe(`"${T1.toISOString()}"`);
  });

  it("creates, filters, updates, and deletes work log entries and enforces If-Match 412", async () => {
    const { controller } = createInMemoryHarness();
    const reqA = REQ_A;
    const reqB = REQ_B;

    // Working: 7.5 hours x £65.00 = £487.50
    const created = await controller.createWorkLog(reqA, {
      date: "2026-11-10",
      description: "Design system tokens",
      hoursWorked: 7.5,
      hourlyRate: 65,
      clientName: "Acme Corp",
      incomeSource: "self-employed",
    });
    expect(created.entry.amount).toBe(487.5);
    expect(created.entry.invoiceId).toBeNull();

    // User B cannot see, edit, or delete User A's work log entry
    const listB = await controller.listWorkLogs(reqB, {});
    expect(listB.entries).toEqual([]);
    await expect(
      controller.updateWorkLog(reqB, created.entry.id, { hoursWorked: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.deleteWorkLog(reqB, created.entry.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    // Stale If-Match on PATCH /work-logs/:id returns 412 Precondition Failed
    await expect(
      controller.updateWorkLog(
        reqA,
        created.entry.id,
        { hoursWorked: 8 },
        '"2026-01-01T00:00:00.000Z"',
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedException);

    // Valid If-Match updates and recalculates amount: 8 hours x £70.00 = £560.00
    const updated = await controller.updateWorkLog(
      reqA,
      created.entry.id,
      { hoursWorked: 8, hourlyRate: 70 },
      `"${T0.toISOString()}"`,
    );
    expect(updated.entry.amount).toBe(560);

    // Filtering by billed=false includes the unbilled entry; billed=true excludes it
    const unbilled = await controller.listWorkLogs(reqA, { billed: "false" });
    expect(unbilled.entries).toHaveLength(1);
    const billed = await controller.listWorkLogs(reqA, { billed: "true" });
    expect(billed.entries).toHaveLength(0);

    const deleted = await controller.deleteWorkLog(reqA, created.entry.id);
    expect(deleted).toEqual({ id: created.entry.id });
    expect((await controller.listWorkLogs(reqA, {})).entries).toEqual([]);
  });

  it("enforces invoice lifecycle, VAT calculation, work-log locking (409), and void unlinking", async () => {
    const { controller } = createInMemoryHarness();
    const req = REQ_A;

    const e1 = (
      await controller.createWorkLog(req, {
        date: "2026-11-01",
        description: "Phase 1 discovery",
        hoursWorked: 10,
        hourlyRate: 62.5,
      })
    ).entry;
    const e2 = (
      await controller.createWorkLog(req, {
        date: "2026-11-02",
        description: "Phase 2 build",
        hoursWorked: 10,
        hourlyRate: 62.5,
      })
    ).entry;

    // Create draft invoice with 20% VAT (Section 10 worked example 1: £1,250 subtotal, £250 VAT, £1,500 total)
    const draftRes = await controller.createInvoice(req, {
      workLogEntryIds: [e1.id, e2.id],
      clientName: "Britannia Media Ltd",
      clientEmail: "accounts@britannia.example",
      issueDate: "2026-11-15",
      vatRatePct: 20,
    });
    const draft = draftRes.invoice;
    expect(draft.invoiceNumber).toBe("INV-0001");
    expect(draft.status).toBe("draft");
    expect(draft.dueDate).toBe("2026-12-15");
    expect(draft.taxYear).toBe("2026/27");
    expect(draft.subtotal).toBe(1250);
    expect(draft.vatRatePct).toBe(20);
    expect(draft.vatAmount).toBe(250);
    expect(draft.total).toBe(1500);
    expect(draft.entries.map((e) => e.id)).toEqual([e1.id, e2.id]);

    // Settings nextInvoiceSequence incremented to 2
    expect((await controller.getSettings(req)).settings.nextInvoiceSequence).toBe(2);

    // Double-invoicing an already linked work log entry returns 409 Conflict
    await expect(
      controller.createInvoice(req, {
        workLogEntryIds: [e1.id],
        clientName: "Duplicate Client",
        issueDate: "2026-11-16",
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    // Editing or deleting a work log entry while attached to a non-void invoice returns 409 Conflict
    await expect(
      controller.updateWorkLog(req, e1.id, { description: "Tamper" }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(controller.deleteWorkLog(req, e1.id)).rejects.toBeInstanceOf(ConflictException);

    // Updating the draft invoice with stale If-Match returns 412 Precondition Failed
    await expect(
      controller.updateInvoice(
        req,
        draft.id,
        { clientName: "Updated Name" },
        '"2026-01-01T00:00:00.000Z"',
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedException);

    // Issue the invoice (draft -> issued)
    const issued = (await controller.issueInvoice(req, draft.id)).invoice;
    expect(issued.status).toBe("issued");

    // Issued invoice cannot be edited or deleted (409 Conflict)
    await expect(
      controller.updateInvoice(req, draft.id, { clientName: "Cannot edit issued" }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(controller.deleteInvoice(req, draft.id)).rejects.toBeInstanceOf(ConflictException);

    // Void the issued invoice -> status becomes void AND linked work logs are unlinked in one transaction
    const voided = (await controller.voidInvoice(req, draft.id)).invoice;
    expect(voided.status).toBe("void");
    expect(voided.entries).toEqual([]);
    expect(voided.subtotal).toBe(1250);
    expect(voided.vatAmount).toBe(250);
    expect(voided.total).toBe(1500);

    // Now the unlinked work logs have invoiceId === null and can be edited or billed on a new invoice
    const afterVoidLogs = (await controller.listWorkLogs(req, { billed: "false" })).entries;
    expect(afterVoidLogs.map((e) => e.id).sort()).toEqual([e1.id, e2.id].sort());

    const editedE1 = await controller.updateWorkLog(req, e1.id, {
      hoursWorked: 3.33,
      hourlyRate: 100.1,
    });
    expect(editedE1.entry.amount).toBe(333.33);

    // Re-invoice e1 on INV-0002 (Section 10 worked example 2: £333.33 at 20% -> £66.67 VAT, £400.00 total)
    const secondDraft = (
      await controller.createInvoice(req, {
        workLogEntryIds: [e1.id],
        clientName: "Britannia Media Ltd",
        issueDate: "2026-11-20",
        vatRatePct: 20,
      })
    ).invoice;
    expect(secondDraft.invoiceNumber).toBe("INV-0002");
    expect(secondDraft.subtotal).toBe(333.33);
    expect(secondDraft.vatAmount).toBe(66.67);
    expect(secondDraft.total).toBe(400);

    // Issue and mark paid
    await controller.issueInvoice(req, secondDraft.id);
    const paid = (await controller.markInvoicePaid(req, secondDraft.id, { paidDate: "2026-11-21" }))
      .invoice;
    expect(paid.status).toBe("paid");
    expect(paid.paidDate).toBe("2026-11-21");

    // Paid invoice cannot be voided or marked paid again
    await expect(controller.voidInvoice(req, secondDraft.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      controller.markInvoicePaid(req, secondDraft.id, { paidDate: "2026-11-22" }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("restores an issued or void invoice to draft, giving a void back the entries it released", async () => {
    const { controller } = createInMemoryHarness();
    const req = REQ_A;
    const log = async (description: string) =>
      (
        await controller.createWorkLog(req, {
          date: "2026-11-01",
          description,
          hoursWorked: 2,
          hourlyRate: 50,
        })
      ).entry;
    const e1 = await log("First task");
    const e2 = await log("Second task");
    const draft = (
      await controller.createInvoice(req, {
        workLogEntryIds: [e1.id, e2.id],
        clientName: "Client X",
        issueDate: "2026-11-15",
      })
    ).invoice;

    // A draft has nothing to restore.
    await expect(controller.restoreInvoiceToDraft(req, draft.id)).rejects.toBeInstanceOf(
      ConflictException,
    );

    // Issued -> draft keeps the number and the entries, and the draft can be edited again.
    await controller.issueInvoice(req, draft.id);
    const reopened = (await controller.restoreInvoiceToDraft(req, draft.id)).invoice;
    expect(reopened.status).toBe("draft");
    expect(reopened.invoiceNumber).toBe(draft.invoiceNumber);
    expect(reopened.entries.map((e) => e.id).sort()).toEqual([e1.id, e2.id].sort());
    expect(
      (await controller.updateInvoice(req, draft.id, { clientName: "Client Y" })).invoice
        .clientName,
    ).toBe("Client Y");

    // Void -> draft links back the entries the void released; totals by hand: 2 x (2 h x £50) = £200.
    await controller.voidInvoice(req, draft.id);
    const restored = (await controller.restoreInvoiceToDraft(req, draft.id)).invoice;
    expect(restored.status).toBe("draft");
    expect(restored.entries.map((e) => e.id).sort()).toEqual([e1.id, e2.id].sort());
    expect(restored.subtotal).toBe(200);
    expect(restored.total).toBe(200);
    const unbilled = (await controller.listWorkLogs(req, { billed: "false" })).entries;
    expect(unbilled).toEqual([]);

    // An entry put on another invoice since the void blocks the restore, and nothing changes.
    await controller.voidInvoice(req, draft.id);
    const other = (
      await controller.createInvoice(req, {
        workLogEntryIds: [e2.id],
        clientName: "Client Z",
        issueDate: "2026-11-20",
      })
    ).invoice;
    await expect(controller.restoreInvoiceToDraft(req, draft.id)).rejects.toThrow(
      INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice,
    );
    expect((await controller.getInvoice(req, draft.id)).invoice.status).toBe("void");
    expect((await controller.getInvoice(req, other.id)).invoice.entries.map((e) => e.id)).toEqual([
      e2.id,
    ]);

    // A paid invoice is never restored.
    await controller.issueInvoice(req, other.id);
    await controller.markInvoicePaid(req, other.id, { paidDate: "2026-11-21" });
    await expect(controller.restoreInvoiceToDraft(req, other.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("refuses to restore a void that kept no entries, as voids made before they were kept", async () => {
    const { controller, invoiceRows } = createInMemoryHarness();
    const req = REQ_A;
    const entry = (
      await controller.createWorkLog(req, {
        date: "2026-11-01",
        description: "Task",
        hoursWorked: 1,
        hourlyRate: 50,
      })
    ).entry;
    const draft = (
      await controller.createInvoice(req, {
        workLogEntryIds: [entry.id],
        clientName: "Client X",
        issueDate: "2026-11-15",
      })
    ).invoice;
    await controller.voidInvoice(req, draft.id);
    const row = invoiceRows.find((r) => r.id === draft.id);
    if (!row) {
      throw new Error("invoice row missing");
    }
    row.voidedEntryIds = [];
    await expect(controller.restoreInvoiceToDraft(req, draft.id)).rejects.toThrow(
      INVOICE_RESTORE_REFUSALS.nothingKept,
    );
  });

  it("refuses to restore a void whose work entry was deleted since", async () => {
    const { controller } = createInMemoryHarness();
    const req = REQ_A;
    const entry = (
      await controller.createWorkLog(req, {
        date: "2026-11-01",
        description: "Task",
        hoursWorked: 1,
        hourlyRate: 50,
      })
    ).entry;
    const draft = (
      await controller.createInvoice(req, {
        workLogEntryIds: [entry.id],
        clientName: "Client X",
        issueDate: "2026-11-15",
      })
    ).invoice;
    await controller.voidInvoice(req, draft.id);
    await controller.deleteWorkLog(req, entry.id);
    await expect(controller.restoreInvoiceToDraft(req, draft.id)).rejects.toThrow(
      INVOICE_RESTORE_REFUSALS.entryDeleted,
    );
  });

  it("marks paid and adds to Self Assessment in one step when asked", async () => {
    const { controller, taxRecordRows } = createInMemoryHarness();
    const req = REQ_A;
    const entry = (
      await controller.createWorkLog(req, {
        date: "2026-11-01",
        description: "Task",
        hoursWorked: 4,
        hourlyRate: 50,
      })
    ).entry;
    const other = (
      await controller.createWorkLog(req, {
        date: "2026-11-02",
        description: "Task",
        hoursWorked: 1,
        hourlyRate: 50,
      })
    ).entry;
    const make = async (entryId: string) => {
      const draft = (
        await controller.createInvoice(req, {
          workLogEntryIds: [entryId],
          clientName: "Client X",
          issueDate: "2026-11-15",
          vatRatePct: 20,
        })
      ).invoice;
      await controller.issueInvoice(req, draft.id);
      return draft;
    };

    // Left out or false, no tax record is made.
    const unticked = await make(other.id);
    await controller.markInvoicePaid(req, unticked.id, {
      paidDate: "2026-11-21",
      addToSelfAssessment: false,
    });
    expect(taxRecordRows).toHaveLength(0);

    const first = await make(entry.id);
    const paid = (
      await controller.markInvoicePaid(req, first.id, {
        paidDate: "2026-11-21",
        addToSelfAssessment: true,
      })
    ).invoice;
    expect(paid.status).toBe("paid");
    expect(paid.taxRecordId).toBeTruthy();
    expect(taxRecordRows).toHaveLength(1);
    // By hand: 4 h x £50 = £200 before VAT (the total with 20% VAT is £240), dated the day paid.
    expect(taxRecordRows[0]).toMatchObject({
      id: paid.taxRecordId,
      amount: 200,
      date: "2026-11-21",
    });
  });

  it("allows deleting a draft invoice and unlinks its work log entries", async () => {
    const { controller } = createInMemoryHarness();
    const req = REQ_A;

    const entry = (
      await controller.createWorkLog(req, {
        date: "2026-11-18",
        description: "Advisory call",
        hoursWorked: 2,
        hourlyRate: 100,
      })
    ).entry;

    const draft = (
      await controller.createInvoice(req, {
        workLogEntryIds: [entry.id],
        clientName: "Draft Client",
        issueDate: "2026-11-18",
      })
    ).invoice;
    expect(draft.vatRatePct).toBeNull();
    expect(draft.vatAmount).toBe(0);
    expect(draft.total).toBe(200);

    const removed = await controller.deleteInvoice(req, draft.id);
    expect(removed).toEqual({ id: draft.id });

    const logs = (await controller.listWorkLogs(req, {})).entries;
    expect(logs[0]?.invoiceId).toBeNull();
  });

  it("syncInvoiceToTax creates a single Self Assessment income row using subtotal (ex-VAT), enforces paid status and If-Match, and is idempotent", async () => {
    const { controller, taxRecordRows } = createInMemoryHarness();
    const req = REQ_A;
    const otherReq = REQ_B;

    const entry = (
      await controller.createWorkLog(req, {
        date: "2026-11-18",
        description: "System design",
        hoursWorked: 12.5,
        hourlyRate: 100,
      })
    ).entry;

    // Subtotal 1250, 20% VAT -> 250 VAT, 1500 total
    const draft = (
      await controller.createInvoice(req, {
        workLogEntryIds: [entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-18",
        vatRatePct: 20,
      })
    ).invoice;
    expect(draft.subtotal).toBe(1250);
    expect(draft.total).toBe(1500);

    // Rejects draft / issued invoices with 409 Conflict
    await expect(controller.syncInvoiceToTax(req, draft.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await controller.issueInvoice(req, draft.id);
    await expect(controller.syncInvoiceToTax(req, draft.id)).rejects.toBeInstanceOf(
      ConflictException,
    );

    const paid = (await controller.markInvoicePaid(req, draft.id, { paidDate: "2026-11-21" }))
      .invoice;

    // Rejects stale If-Match with 412 PreconditionFailedException
    await expect(
      controller.syncInvoiceToTax(req, paid.id, `"1999-01-01T00:00:00.000Z"`),
    ).rejects.toBeInstanceOf(PreconditionFailedException);

    // Rejects other user with 404 NotFoundException
    await expect(controller.syncInvoiceToTax(otherReq, paid.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    // Valid sync with current ETag creates one TaxRecord using subtotal (1250), not total (1500)
    const setHeader = vi.fn();
    const synced = (
      await controller.syncInvoiceToTax(req, paid.id, `"${paid.updatedAt}"`, {
        setHeader,
      } as never)
    ).invoice;
    expect(setHeader).toHaveBeenCalledWith("ETag", expect.any(String));
    expect(synced.taxRecordId).toBeTruthy();
    expect(taxRecordRows).toHaveLength(1);
    expect(taxRecordRows[0]).toMatchObject({
      id: synced.taxRecordId,
      userId: OWNER_A,
      type: "income",
      source: "self-employed",
      category: "self_employed_income",
      name: "Invoice INV-0001 - Acme Ltd",
      amount: 1250,
      frequency: "one-off",
      date: "2026-11-21",
    });
    // The Self Assessment estimate counts the synced row as self-employed income: a one-off
    // 1,250 paid on 21 November 2026 falls in tax year 2026/27 (6 April 2026 to 5 April 2027),
    // so the year's self-employed income is that one row, 1,250. No other records, no salary.
    const row = taxRecordRows[0] as TaxRecord;
    const estimate = calculateUKTax(
      "2026/27",
      [{ ...row, id: row.id, endDate: null, notes: null }],
      0,
      100,
    );
    expect(estimate.seIncomeGross).toBe(1250);

    // Idempotent second call does not create a duplicate TaxRecord
    const syncedAgain = (await controller.syncInvoiceToTax(req, paid.id, `"${synced.updatedAt}"`))
      .invoice;
    expect(syncedAgain.taxRecordId).toBe(synced.taxRecordId);
    expect(taxRecordRows).toHaveLength(1);

    // If the referenced TaxRecord was deleted, re-syncing creates a fresh one
    taxRecordRows.splice(0, taxRecordRows.length);
    const resynced = (await controller.syncInvoiceToTax(req, paid.id, `"${syncedAgain.updatedAt}"`))
      .invoice;
    expect(taxRecordRows).toHaveLength(1);
    expect(resynced.taxRecordId).toBe(taxRecordRows[0]?.id);
  });

  describe("concurrent lifecycle calls lock the invoice row", () => {
    async function issuedInvoice() {
      const h = createInMemoryHarness();
      const entry = await h.service.createWorkLog(OWNER_A, {
        date: "2026-11-18",
        description: "System design",
        hoursWorked: 2,
        hourlyRate: 100,
      });
      const { invoice } = await h.service.createInvoice(OWNER_A, {
        workLogEntryIds: [entry.entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-18",
        vatRatePct: null,
      });
      await h.service.issueInvoice(OWNER_A, invoice.id);
      return { ...h, id: invoice.id };
    }

    it("two concurrent syncs to tax create exactly one TaxRecord", async () => {
      const h = await issuedInvoice();
      await h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2026-11-21" });
      const [a, b] = await Promise.all([
        h.service.syncInvoiceToTax(OWNER_A, h.id),
        h.service.syncInvoiceToTax(OWNER_A, h.id),
      ]);
      expect(h.taxRecordRows).toHaveLength(1);
      expect(a.invoice.taxRecordId).toBe(h.taxRecordRows[0]?.id);
      expect(b.invoice.taxRecordId).toBe(h.taxRecordRows[0]?.id);
    });

    it("two concurrent mark-paid calls: one succeeds, the other is a 409", async () => {
      const h = await issuedInvoice();
      const results = await Promise.allSettled([
        h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2026-11-20" }),
        h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2026-11-21" }),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
      expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
      expect(h.invoiceRows[0]?.paidDate).toBe("2026-11-20");
    });

    it("a void racing a mark-paid cannot leave a paid invoice marked void", async () => {
      const h = await issuedInvoice();
      const results = await Promise.allSettled([
        h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2026-11-21" }),
        h.service.voidInvoice(OWNER_A, h.id),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
      expect(h.invoiceRows[0]?.status).toBe("paid");
    });

    it("a second concurrent issue of the same draft is a 409", async () => {
      const h = createInMemoryHarness();
      const entry = await h.service.createWorkLog(OWNER_A, {
        date: "2026-11-18",
        description: "System design",
        hoursWorked: 2,
        hourlyRate: 100,
      });
      const { invoice } = await h.service.createInvoice(OWNER_A, {
        workLogEntryIds: [entry.entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-18",
        vatRatePct: null,
      });
      const results = await Promise.allSettled([
        h.service.issueInvoice(OWNER_A, invoice.id),
        h.service.issueInvoice(OWNER_A, invoice.id),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
      expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
      expect(h.invoiceRows[0]?.status).toBe("issued");
    });
  });

  describe("markInvoicePaid checks the paid date (S23 follow-ups ruling 1)", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("accepts the issue date and today, and leaves the invoice issued on a refusal", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-20T12:00:00.000Z"));

      const sameDay = await issuedOn("2026-11-18");
      const paidSameDay = await sameDay.service.markInvoicePaid(OWNER_A, sameDay.id, {
        paidDate: "2026-11-18",
      });
      expect(paidSameDay.invoice.paidDate).toBe("2026-11-18");

      const today = await issuedOn("2026-11-18");
      const paidToday = await today.service.markInvoicePaid(OWNER_A, today.id, {
        paidDate: "2026-11-20",
      });
      expect(paidToday.invoice.status).toBe("paid");

      const refused = await issuedOn("2026-11-18");
      expect(
        await refusal(
          refused.service.markInvoicePaid(OWNER_A, refused.id, { paidDate: "2026-11-21" }),
        ),
      ).toEqual({ code: "validation_failed", message: "The paid date cannot be after today." });
      expect(refused.invoiceRows[0]?.status).toBe("issued");
      expect(refused.invoiceRows[0]?.paidDate ?? null).toBeNull();
    });

    it("refuses a date before the issue date, and a date that does not exist", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2028-03-01T12:00:00.000Z"));
      const h = await issuedOn("2027-02-10");

      expect(
        await refusal(h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2027-02-09" })),
      ).toEqual({
        code: "validation_failed",
        message: "The paid date cannot be before the issue date.",
      });
      expect(
        await refusal(h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2027-02-29" })),
      ).toEqual({ code: "validation_failed", message: "The paid date is not a valid date." });

      const leap = await h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2028-02-29" });
      expect(leap.invoice.paidDate).toBe("2028-02-29");
    });

    it("works out today in London, not UTC", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      // 23:30 UTC on 30 June is 00:30 on 1 July in London (BST).
      vi.setSystemTime(new Date("2026-06-30T23:30:00.000Z"));
      const h = await issuedOn("2026-06-30");
      const paid = await h.service.markInvoicePaid(OWNER_A, h.id, { paidDate: "2026-07-01" });
      expect(paid.invoice.paidDate).toBe("2026-07-01");
    });
  });

  describe("undoing and moving a payment", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("marks a paid invoice as not paid and takes its income out of Self Assessment", async () => {
      const { controller, invoiceRows, taxRecordRows, paid } = await paidInvoice();
      // By hand: 4 h x £50 = £200 before VAT, in 2025/26 (which ends 5 April 2026).
      expect(selfEmployedIncome(taxRecordRows, "2025/26")).toBe(200);
      const issuedAt = invoiceRows[0]?.issuedAt;

      const { invoice } = await controller.markInvoiceUnpaid(REQ_A, paid.id);

      expect(invoice).toMatchObject({
        status: "issued",
        paidDate: null,
        taxRecordId: null,
        lineCount: 1,
        subtotal: 200,
        total: 240,
      });
      expect(taxRecordRows).toEqual([]);
      expect(selfEmployedIncome(taxRecordRows, "2025/26")).toBe(0);
      // It was issued once, so it stays in that month's count of issued invoices.
      expect(invoiceRows[0]?.issuedAt).toEqual(issuedAt);
      expect(invoiceRows[0]?.issuedAt).toBeInstanceOf(Date);
      await expect(controller.markInvoiceUnpaid(REQ_A, paid.id)).rejects.toThrow(ConflictException);
    });

    it("marks an invoice that was never added to Self Assessment as not paid, touching no record", async () => {
      const { controller, taxRecordRows, paid } = await paidInvoice(false);
      const own = Object.assign(new TaxRecord(), { id: "own", userId: OWNER_A, amount: 900 });
      taxRecordRows.push(own);
      const { invoice } = await controller.markInvoiceUnpaid(REQ_A, paid.id);
      expect(invoice).toMatchObject({ status: "issued", paidDate: null, taxRecordId: null });
      expect(taxRecordRows).toEqual([own]);
    });

    it("moves the paid date and its income across the end of the tax year together", async () => {
      const { controller, taxRecordRows, paid } = await paidInvoice();
      const { invoice } = await controller.changeInvoicePaidDate(REQ_A, paid.id, {
        paidDate: "2026-04-06",
      });
      expect(invoice).toMatchObject({
        status: "paid",
        paidDate: "2026-04-06",
        taxYear: "2026/27",
        taxRecordId: paid.taxRecordId,
      });
      expect(taxRecordRows).toHaveLength(1);
      expect(taxRecordRows[0]).toMatchObject({ date: "2026-04-06", endDate: null, amount: 200 });
      // The £200 leaves 2025/26 and joins 2026/27; it is in exactly one of them.
      expect(selfEmployedIncome(taxRecordRows, "2025/26")).toBe(0);
      expect(selfEmployedIncome(taxRecordRows, "2026/27")).toBe(200);

      // 5 April is the last day of the old year.
      await controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-05" });
      expect(selfEmployedIncome(taxRecordRows, "2025/26")).toBe(200);
      expect(selfEmployedIncome(taxRecordRows, "2026/27")).toBe(0);
    });

    it("keeps an amount the person changed on the record", async () => {
      const { controller, taxRecordRows, paid } = await paidInvoice();
      must(taxRecordRows[0], "record").amount = 150;
      await controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-10" });
      expect(taxRecordRows[0]).toMatchObject({ amount: 150, date: "2026-04-10" });
    });

    it("moves only the invoice when it was never added to Self Assessment", async () => {
      const { controller, taxRecordRows, paid } = await paidInvoice(false);
      const { invoice } = await controller.changeInvoicePaidDate(REQ_A, paid.id, {
        paidDate: "2026-04-06",
      });
      expect(invoice).toMatchObject({ paidDate: "2026-04-06", taxRecordId: null });
      expect(taxRecordRows).toEqual([]);
    });

    it.each([
      ["2026-03-19", "The paid date cannot be before the issue date."],
      ["2026-05-02", "The paid date cannot be after today."],
      ["2026-02-30", "The paid date is not a valid date."],
    ])("refuses a paid date of %s and changes nothing", async (paidDate, message) => {
      const { controller, invoiceRows, taxRecordRows, paid } = await paidInvoice();
      await expect(controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate })).rejects.toThrow(
        message,
      );
      expect(invoiceRows[0]?.paidDate).toBe("2026-03-30");
      expect(taxRecordRows[0]?.date).toBe("2026-03-30");
    });

    it.each([
      ["income every month", { frequency: "monthly" as const }],
      ["a whole year's income", { frequency: "annual" as const, amount: 20_000 }],
      ["another source of income", { source: "savings" as const }],
      ["an expense", { type: "expense" as const }],
    ])("refuses both once its record has become %s", async (_name, change) => {
      const { controller, invoiceRows, taxRecordRows, paid } = await paidInvoice();
      Object.assign(must(taxRecordRows[0], "record"), change);
      await expect(controller.markInvoiceUnpaid(REQ_A, paid.id)).rejects.toThrow(
        INVOICE_REFUSALS.recordChanged,
      );
      await expect(
        controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-06" }),
      ).rejects.toThrow(INVOICE_REFUSALS.recordChanged);
      expect(invoiceRows[0]).toMatchObject({ status: "paid", paidDate: "2026-03-30" });
      expect(taxRecordRows).toHaveLength(1);
      expect(taxRecordRows[0]?.date).toBe("2026-03-30");
    });

    it("never deletes a receipt: marking as not paid is refused, moving the date is not", async () => {
      const { controller, invoiceRows, taxRecordRows, paid } = await paidInvoice();
      Object.assign(taxRecordRows[0] ?? {}, { receiptKey: "receipts/one" });
      await expect(controller.markInvoiceUnpaid(REQ_A, paid.id)).rejects.toThrow(
        INVOICE_REFUSALS.recordHasReceipt,
      );
      expect(invoiceRows[0]).toMatchObject({ status: "paid", taxRecordId: paid.taxRecordId });
      expect(taxRecordRows).toHaveLength(1);
      await controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-06" });
      expect(taxRecordRows[0]?.date).toBe("2026-04-06");
    });

    it("refuses an invoice that is not paid, a stale version and another person's invoice", async () => {
      const { controller, invoiceRows, paid } = await paidInvoice();
      const stale = '"2020-01-01T00:00:00.000Z"';
      await expect(controller.markInvoiceUnpaid(REQ_A, paid.id, stale)).rejects.toThrow(
        PreconditionFailedException,
      );
      await expect(
        controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-06" }, stale),
      ).rejects.toThrow(PreconditionFailedException);
      await expect(controller.markInvoiceUnpaid(REQ_B, paid.id)).rejects.toThrow(NotFoundException);
      await expect(
        controller.changeInvoicePaidDate(REQ_B, paid.id, { paidDate: "2026-04-06" }),
      ).rejects.toThrow(NotFoundException);
      expect(invoiceRows[0]).toMatchObject({ status: "paid", paidDate: "2026-03-30" });
      must(invoiceRows[0], "invoice").status = "issued";
      await expect(
        controller.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-06" }),
      ).rejects.toThrow(ConflictException);
    });

    it("works while Self Assessment is closed to the person, so nothing they added is stranded", async () => {
      const { service, taxRecordRows, paid } = await paidInvoice();
      const closed = new InvoicingController(service, { isEnabled: async () => false });
      await closed.changeInvoicePaidDate(REQ_A, paid.id, { paidDate: "2026-04-06" });
      expect(taxRecordRows[0]?.date).toBe("2026-04-06");
      await closed.markInvoiceUnpaid(REQ_A, paid.id);
      expect(taxRecordRows).toEqual([]);
    });
  });

  describe("a draft's own invoice number", () => {
    it("keeps the number given and leaves the sequence where it was", async () => {
      const { controller, settingsRows } = createInMemoryHarness();
      expect((await draftFor(controller)).invoiceNumber).toBe("INV-0001");
      expect((await draftFor(controller, " 2024/17 ")).invoiceNumber).toBe("2024/17");
      expect(settingsRows[0]?.nextInvoiceSequence).toBe(2);
      expect((await draftFor(controller)).invoiceNumber).toBe("INV-0002");
      expect(settingsRows[0]?.nextInvoiceSequence).toBe(3);
    });

    it("steps over numbers typed by hand when the sequence reaches them", async () => {
      const { controller, settingsRows } = createInMemoryHarness();
      await draftFor(controller, "INV-0001");
      await draftFor(controller, "inv-0002");
      await draftFor(controller, "INV-0004");
      expect((await draftFor(controller)).invoiceNumber).toBe("INV-0003");
      expect(settingsRows[0]?.nextInvoiceSequence).toBe(4);
      expect((await draftFor(controller)).invoiceNumber).toBe("INV-0005");
      expect(settingsRows[0]?.nextInvoiceSequence).toBe(6);
    });

    it("refuses a number another of the person's invoices has, ignoring case, void ones included", async () => {
      const { controller, invoiceRows, workLogRows } = createInMemoryHarness();
      const first = await draftFor(controller, "ACME-7");
      await controller.voidInvoice(REQ_A, first.id);
      await expect(draftFor(controller, "acme-7")).rejects.toThrow(INVOICE_REFUSALS.numberTaken);
      expect(invoiceRows).toHaveLength(1);
      expect(workLogRows.every((row) => row.invoiceId === null)).toBe(true);
      // Another person's numbers are their own.
      expect((await draftFor(controller, "ACME-7", REQ_B)).invoiceNumber).toBe("ACME-7");
    });

    it("changes a draft's number, but not to another invoice's, and not once issued", async () => {
      const { controller, settingsRows } = createInMemoryHarness();
      const draft = await draftFor(controller);
      await draftFor(controller, "ACME-7");
      await expect(
        controller.updateInvoice(REQ_A, draft.id, { invoiceNumber: "acme-7" }),
      ).rejects.toThrow(INVOICE_REFUSALS.numberTaken);
      const recased = await controller.updateInvoice(REQ_A, draft.id, {
        invoiceNumber: "inv-0001",
      });
      expect(recased.invoice.invoiceNumber).toBe("inv-0001");
      const changed = await controller.updateInvoice(REQ_A, draft.id, { invoiceNumber: "OLD-3" });
      expect(changed.invoice).toMatchObject({ invoiceNumber: "OLD-3", clientName: "Client X" });
      expect(settingsRows[0]?.nextInvoiceSequence).toBe(2);
      await controller.issueInvoice(REQ_A, draft.id);
      await expect(
        controller.updateInvoice(REQ_A, draft.id, { invoiceNumber: "OLD-4" }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe("a void invoice's lines", () => {
    it("keeps what it billed, in date order, after its entries are changed or deleted", async () => {
      const { controller, invoice, earlier } = await voidedInvoice();
      // By hand: 2 h x £60 = £120 and 1.5 h x £60 = £90, so 3.5 h and £210.
      const lines = [
        {
          date: "2026-11-02",
          description: "Design",
          hoursWorked: 2,
          hourlyRate: 60,
          amount: 120,
          notes: "Two rounds",
        },
        {
          date: "2026-11-05",
          description: "Review",
          hoursWorked: 1.5,
          hourlyRate: 60,
          amount: 90,
          notes: null,
        },
      ];
      expect(invoice).toMatchObject({ status: "void", entries: [], lineCount: 2, totalHours: 3.5 });
      expect(invoice.voidedLines).toEqual(lines);
      await controller.deleteWorkLog(REQ_A, earlier.id);
      const read = (await controller.getInvoice(REQ_A, invoice.id)).invoice;
      expect(read.voidedLines).toEqual(lines);
      expect(read).toMatchObject({ entries: [], lineCount: 2, totalHours: 3.5, subtotal: 210 });
    });

    it("drops the copy when it is restored, and says nothing was kept for an older void", async () => {
      const { controller, invoiceRows, invoice } = await voidedInvoice();
      must(invoiceRows[0], "invoice").voidedLines = null;
      const older = (await controller.getInvoice(REQ_A, invoice.id)).invoice;
      expect(older).toMatchObject({
        voidedLines: null,
        lineCount: 0,
        totalHours: 0,
        subtotal: 210,
      });
      must(invoiceRows[0], "invoice").voidedLines = [];
      const { invoice: draft } = await controller.restoreInvoiceToDraft(REQ_A, invoice.id);
      expect(draft).toMatchObject({ status: "draft", voidedLines: null, lineCount: 2 });
      expect(invoiceRows[0]?.voidedLines).toBeNull();
    });
  });

  describe("Flump Plus monthly issue limit", () => {
    it("sets issuedAt and checks invoices_per_month on issueInvoice", async () => {
      const assertWithinLimit = vi.fn().mockResolvedValue(undefined);
      const h = createInMemoryHarness(allowAllPlanService({ assertWithinLimit }));
      const { entry } = await h.service.createWorkLog(OWNER_A, {
        date: "2026-11-10",
        description: "Work",
        hoursWorked: 1,
        hourlyRate: 100,
      });
      const { invoice } = await h.service.createInvoice(OWNER_A, {
        workLogEntryIds: [entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-10",
        vatRatePct: null,
      });
      await h.service.issueInvoice(OWNER_A, invoice.id);
      expect(assertWithinLimit).toHaveBeenCalledWith(
        OWNER_A,
        "invoices_per_month",
        expect.objectContaining({ manager: expect.anything() }),
      );
      expect(h.invoiceRows[0]?.status).toBe("issued");
      expect(h.invoiceRows[0]?.issuedAt).toBeInstanceOf(Date);
    });

    it("leaves the invoice as draft when assertWithinLimit throws 403", async () => {
      const assertWithinLimit = vi
        .fn()
        .mockRejectedValue(
          new ForbiddenException({ code: "plan_limit_reached", limit: "invoices_per_month" }),
        );
      const h = createInMemoryHarness(allowAllPlanService({ assertWithinLimit }));
      const { entry } = await h.service.createWorkLog(OWNER_A, {
        date: "2026-11-10",
        description: "Work",
        hoursWorked: 1,
        hourlyRate: 100,
      });
      const { invoice } = await h.service.createInvoice(OWNER_A, {
        workLogEntryIds: [entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-10",
        vatRatePct: null,
      });
      await expect(h.service.issueInvoice(OWNER_A, invoice.id)).rejects.toThrow(ForbiddenException);
      expect(h.invoiceRows[0]?.status).toBe("draft");
      expect(h.invoiceRows[0]?.issuedAt ?? null).toBeNull();
    });

    it("takes an invoice restored to draft out of the monthly count; issuing it again checks the limit afresh", async () => {
      const assertWithinLimit = vi.fn().mockResolvedValue(undefined);
      const h = createInMemoryHarness(allowAllPlanService({ assertWithinLimit }));
      const { entry } = await h.service.createWorkLog(OWNER_A, {
        date: "2026-11-10",
        description: "Work",
        hoursWorked: 1,
        hourlyRate: 100,
      });
      const { invoice } = await h.service.createInvoice(OWNER_A, {
        workLogEntryIds: [entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-10",
        vatRatePct: null,
      });
      await h.service.issueInvoice(OWNER_A, invoice.id);
      expect(h.invoiceRows[0]?.issuedAt).toBeInstanceOf(Date);
      await h.service.restoreInvoiceToDraft(OWNER_A, invoice.id);
      expect(h.invoiceRows[0]?.issuedAt ?? null).toBeNull();
      // At the limit now: issuing again is refused and the invoice stays a draft out of the count.
      assertWithinLimit.mockRejectedValue(
        new ForbiddenException({ code: "plan_limit_reached", limit: "invoices_per_month" }),
      );
      await expect(h.service.issueInvoice(OWNER_A, invoice.id)).rejects.toThrow(ForbiddenException);
      expect(assertWithinLimit).toHaveBeenCalledTimes(2);
      expect(h.invoiceRows[0]?.status).toBe("draft");
      expect(h.invoiceRows[0]?.issuedAt ?? null).toBeNull();
    });

    it("takes a void invoice restored to draft out of the monthly count", async () => {
      const h = createInMemoryHarness();
      const { entry } = await h.service.createWorkLog(OWNER_A, {
        date: "2026-11-10",
        description: "Work",
        hoursWorked: 1,
        hourlyRate: 100,
      });
      const { invoice } = await h.service.createInvoice(OWNER_A, {
        workLogEntryIds: [entry.id],
        clientName: "Acme Ltd",
        issueDate: "2026-11-10",
        vatRatePct: null,
      });
      await h.service.issueInvoice(OWNER_A, invoice.id);
      await h.service.voidInvoice(OWNER_A, invoice.id);
      expect(h.invoiceRows[0]?.issuedAt).toBeInstanceOf(Date);
      await h.service.restoreInvoiceToDraft(OWNER_A, invoice.id);
      expect(h.invoiceRows[0]?.status).toBe("draft");
      expect(h.invoiceRows[0]?.issuedAt ?? null).toBeNull();
    });
  });
});

/** An issued invoice in a fresh in-memory harness, issued on `issueDate`. */
async function issuedOn(issueDate: string) {
  const h = createInMemoryHarness();
  const entry = await h.service.createWorkLog(OWNER_A, {
    date: issueDate,
    description: "System design",
    hoursWorked: 2,
    hourlyRate: 100,
  });
  const { invoice } = await h.service.createInvoice(OWNER_A, {
    workLogEntryIds: [entry.entry.id],
    clientName: "Acme Ltd",
    issueDate,
    vatRatePct: null,
  });
  await h.service.issueInvoice(OWNER_A, invoice.id);
  return { ...h, id: invoice.id };
}

/** The body of the 400 a call was refused with; fails when it was not refused that way. */
async function refusal(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    if (error instanceof BadRequestException) {
      return error.getResponse();
    }
  }
  throw new Error("expected a 400 refusal");
}
