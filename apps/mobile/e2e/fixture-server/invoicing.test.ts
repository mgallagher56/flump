/**
 * @jest-environment node
 */
/**
 * The fixture server's work log and invoicing (E12 S23 PR D): the routes `invoicing.yaml` drives,
 * held across writes until a reset, with the contract's strict bodies, If-Match and ETags,
 * `Idempotency-Key` on the creates, a page at a time, and the sync adding one tax record.
 */
import { createHash, randomBytes } from "node:crypto";
import type { InvoiceDto, WorkLogEntryDto } from "@flump/api-contract";
import {
  DeleteInvoiceResponse,
  ErrorResponse,
  etagFor,
  InvoiceListResponse,
  InvoiceResponse,
  InvoicingSettingsResponse,
  TaxRecordListResponse,
  UserProfileResponse,
  WorkLogEntryListResponse,
  WorkLogEntryResponse,
} from "@flump/api-contract";
import { inferModules, INITIAL_VALUES } from "@flump/finance-engine/onboarding";
import { stringField } from "./parse-body";
import type { FixtureServer } from "./server";
import { startFixtureServer } from "./server";
import { newSigningKey } from "./tokens";

const signingKey = newSigningKey();
const CLIENT_ID = "client_e2e_invoicing";
const REDIRECT = "flump://auth/callback";
const NOW = Date.UTC(2026, 10, 25, 12, 0, 0);

let server: FixtureServer;

beforeEach(async () => {
  server = await startFixtureServer({ port: 0, clientId: CLIENT_ID, now: () => NOW, signingKey });
  server.setScenario({ data: "self-employed" });
});

afterEach(async () => {
  await server.close();
});

interface Init {
  method?: string;
  body?: unknown;
  ifMatch?: string;
  idempotencyKey?: string;
}

/** Signs in through the stand-in; returns a fetch with the access token. */
async function signedIn() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: "code",
    provider: "authkit",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
  });
  const auth = await fetch(`${server.origin}/user_management/authorize?${query}`, {
    redirect: "manual",
  });
  const code = new URL(auth.headers.get("location") ?? "").searchParams.get("code") ?? "";
  const tokens = await fetch(`${server.origin}/user_management/authenticate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
    }),
  });
  const accessToken = stringField(await tokens.json(), "access_token");
  return (path: string, init: Init = {}) =>
    fetch(`${server.origin}/v1${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${accessToken}`,
        ...(init.body !== undefined && { "content-type": "application/json" }),
        ...(init.ifMatch !== undefined && { "if-match": init.ifMatch }),
        ...(init.idempotencyKey && { "idempotency-key": init.idempotencyKey }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
}

type Api = Awaited<ReturnType<typeof signedIn>>;

const errorCode = async (res: Response) => ErrorResponse.parse(await res.json()).code;

/** Every page of a list, as the app reads it: the body's cursor always equals the header's. */
async function allPages<T>(
  api: Api,
  path: string,
  parse: (body: unknown) => { rows: Array<T>; nextCursor: string | null },
) {
  const rows: Array<T> = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const res: Response = await api(`${path}${cursor ? `?cursor=${cursor}` : ""}`);
    expect(res.status).toBe(200);
    const page = parse(await res.json());
    rows.push(...page.rows);
    cursor = res.headers.get("x-next-cursor");
    expect(page.nextCursor).toBe(cursor);
    pages += 1;
  } while (cursor !== null && pages < 10);
  return { rows, pages };
}

const workLogs = (api: Api) =>
  allPages<WorkLogEntryDto>(api, "/work-logs", (b) => {
    const page = WorkLogEntryListResponse.parse(b);
    return { rows: page.entries, nextCursor: page.nextCursor };
  });
const invoices = (api: Api) =>
  allPages<InvoiceDto>(api, "/invoices", (b) => {
    const page = InvoiceListResponse.parse(b);
    return { rows: page.invoices, nextCursor: page.nextCursor };
  });

const ENTRY = {
  date: "2026-11-24",
  description: "Logo refresh",
  hoursWorked: 2,
  hourlyRate: 60,
  clientName: null,
};

async function addEntry(
  api: Api,
  body: typeof ENTRY = ENTRY,
  key = randomBytes(8).toString("hex"),
) {
  const res = await api("/work-logs", { method: "POST", body, idempotencyKey: key });
  expect(res.status).toBe(201);
  return WorkLogEntryResponse.parse(await res.json()).entry;
}

async function draftFor(api: Api, entryIds: Array<string>, vatRatePct: number | null = null) {
  const res = await api("/invoices", {
    method: "POST",
    body: {
      workLogEntryIds: entryIds,
      clientName: "Harbour Books",
      issueDate: "2026-11-25",
      vatRatePct,
    },
    idempotencyKey: randomBytes(8).toString("hex"),
  });
  expect(res.status).toBe(201);
  return InvoiceResponse.parse(await res.json()).invoice;
}

async function act(
  api: Api,
  invoice: InvoiceDto,
  action: string,
  body: { paidDate?: string; extra?: boolean } = {},
) {
  const res = await api(`/invoices/${invoice.id}/${action}`, {
    method: "POST",
    body,
    ifMatch: etagFor(invoice.updatedAt),
  });
  return res;
}

const invoiceOf = async (res: Response) => InvoiceResponse.parse(await res.json()).invoice;

describe("the self-employed household's pages", () => {
  it("are those set-up saves for them, with Self Assessment since switched off", async () => {
    // The invoicing switch alone shows Work log and invoicing: without it `invoicing.yaml` had no
    // row to open, while the flow still counted on being self-employed (16 to 21 December 2026).
    const api = await signedIn();
    const { enabledPages } = UserProfileResponse.parse(await (await api("/user-profile")).json());
    const saved = inferModules({ ...INITIAL_VALUES, employmentType: "self-employed" });
    expect(saved).toEqual(expect.arrayContaining(["tax", "invoicing"]));
    expect(enabledPages).toEqual(saved.filter((page) => page !== "tax"));
  });
});

describe("the invoicing settings", () => {
  it("the self-employed household's are saved, with an ETag, a £60 rate and INV- numbering", async () => {
    const api = await signedIn();
    const res = await api("/invoicing/settings");
    const { settings } = InvoicingSettingsResponse.parse(await res.json());
    expect(settings).toMatchObject({ defaultHourlyRate: 60, invoicePrefix: "INV-" });
    expect(settings.nextInvoiceSequence).toBe(1);
    expect(res.headers.get("etag")).toBe(etagFor(settings.updatedAt ?? ""));
  });

  it("other households have never saved theirs: defaults, no id and no ETag", async () => {
    server.setScenario({ data: "renter" });
    const api = await signedIn();
    const res = await api("/invoicing/settings");
    const { settings } = InvoicingSettingsResponse.parse(await res.json());
    expect(settings).toMatchObject({ id: null, updatedAt: null, defaultHourlyRate: null });
    expect(res.headers.get("etag")).toBeNull();
  });

  it("a PATCH with the current If-Match saves; a stale one is 412; a loose body is 400", async () => {
    const api = await signedIn();
    const { settings } = InvoicingSettingsResponse.parse(
      await (await api("/invoicing/settings")).json(),
    );
    const etag = etagFor(settings.updatedAt ?? "");
    const saved = await api("/invoicing/settings", {
      method: "PATCH",
      body: { invoicePrefix: " SN- ", nextInvoiceSequence: 12, vatNumber: null },
      ifMatch: etag,
    });
    expect(saved.status).toBe(200);
    const after = InvoicingSettingsResponse.parse(await saved.json()).settings;
    expect(after).toMatchObject({ invoicePrefix: "SN-", nextInvoiceSequence: 12 });
    expect(saved.headers.get("etag")).toBe(etagFor(after.updatedAt ?? ""));

    const stale = await api("/invoicing/settings", {
      method: "PATCH",
      body: { invoicePrefix: "X-" },
      ifMatch: etag,
    });
    expect(stale.status).toBe(412);
    expect(await errorCode(stale)).toBe("precondition_failed");

    const loose = await api("/invoicing/settings", {
      method: "PATCH",
      body: { invoicePrefix: "X-", colour: "green" },
      ifMatch: etagFor(after.updatedAt ?? ""),
    });
    expect(loose.status).toBe(400);
    expect(server.stats().invoicingWrites).toBe(1);
  });

  it("settings never saved take a first PATCH without If-Match, which creates them", async () => {
    server.setScenario({ data: "renter" });
    const api = await signedIn();
    const res = await api("/invoicing/settings", {
      method: "PATCH",
      body: { businessName: "Renter Studio" },
    });
    expect(res.status).toBe(200);
    const { settings } = InvoicingSettingsResponse.parse(await res.json());
    expect(settings.id).not.toBeNull();
    expect(settings.updatedAt).not.toBeNull();
  });

  it("a blank If-Match is read as none, as the backend reads it", async () => {
    server.setScenario({ data: "renter" });
    const api = await signedIn();
    const first = await api("/invoicing/settings", {
      method: "PATCH",
      body: { businessName: "Renter Studio" },
      ifMatch: "",
    });
    expect(first.status).toBe(200);
    const again = await api("/invoicing/settings", {
      method: "PATCH",
      body: { businessName: "Renter Studio Two" },
      ifMatch: " ",
    });
    expect(again.status).toBe(200);
    expect(InvoicingSettingsResponse.parse(await again.json()).settings.businessName).toBe(
      "Renter Studio Two",
    );
  });
});

describe("the work log and invoices", () => {
  it("holds the flow's journey: add, draft, issue, paid, Self Assessment, and the figures follow", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    expect(entry).toMatchObject({ amount: 120, invoiceId: null, incomeSource: "self-employed" });

    const draft = await draftFor(api, [entry.id]);
    expect(draft).toMatchObject({
      invoiceNumber: "INV-0001",
      status: "draft",
      dueDate: "2026-12-25",
      lineCount: 1,
      subtotal: 120,
      total: 120,
      taxYear: "2026/27",
    });
    // The next number moved on, and the entry is billed.
    const { settings } = InvoicingSettingsResponse.parse(
      await (await api("/invoicing/settings")).json(),
    );
    expect(settings.nextInvoiceSequence).toBe(2);
    expect((await workLogs(api)).rows[0]?.invoiceId).toBe(draft.id);

    const issued = InvoiceResponse.parse(await (await act(api, draft, "issue")).json()).invoice;
    expect(issued.status).toBe("issued");
    const paidRes = await act(api, issued, "mark-paid", { paidDate: "2026-11-25" });
    expect(paidRes.status).toBe(200);
    const paid = InvoiceResponse.parse(await paidRes.json()).invoice;
    expect(paid).toMatchObject({ status: "paid", paidDate: "2026-11-25", taxRecordId: null });

    const syncRes = await act(api, paid, "sync-to-tax");
    expect(syncRes.status).toBe(200);
    const synced = InvoiceResponse.parse(await syncRes.json()).invoice;
    expect(synced.taxRecordId).not.toBeNull();
    const records = TaxRecordListResponse.parse(await (await api("/tax-records?cursor=2")).json());
    expect(records).toEqual([
      expect.objectContaining({
        id: synced.taxRecordId,
        name: "Invoice INV-0001 - Harbour Books",
        amount: 120,
        frequency: "one-off",
        date: "2026-11-25",
        source: "self-employed",
      }),
    ]);

    // Synced again, it adds nothing: the existing record is kept. The checked If-Match still bumps
    // the version, as the backend's claimVersion does, so the old ETag is now stale.
    const again = await act(api, synced, "sync-to-tax");
    const resynced = InvoiceResponse.parse(await again.json()).invoice;
    expect(resynced.taxRecordId).toBe(synced.taxRecordId);
    expect(Date.parse(resynced.updatedAt)).toBeGreaterThan(Date.parse(synced.updatedAt));
    expect(again.headers.get("etag")).toBe(etagFor(resynced.updatedAt));
    expect((await act(api, synced, "sync-to-tax")).status).toBe(412);
    expect(TaxRecordListResponse.parse(await (await api("/tax-records?cursor=3")).json())).toEqual(
      [],
    );
    expect(server.stats().invoicingWrites).toBe(6);

    // A reset starts the household again.
    await fetch(`${server.origin}/__fixture/reset`, { method: "POST" });
    server.setScenario({ data: "self-employed" });
    const fresh = await signedIn();
    expect((await invoices(fresh)).rows).toEqual([]);
    expect(server.stats().invoicingWrites).toBe(0);
  });

  it("lists come a page at a time with the cursor in the header and the body", async () => {
    const api = await signedIn();
    await addEntry(api, { ...ENTRY, date: "2026-11-20" });
    await addEntry(api, { ...ENTRY, date: "2026-11-22", description: "Later" });
    const { rows, pages } = await workLogs(api);
    expect(pages).toBe(2);
    expect(rows.map((r) => r.date)).toEqual(["2026-11-22", "2026-11-20"]);
    expect((await api("/work-logs?cursor=9")).status).toBe(400);
  });

  it("a create with the same Idempotency-Key and body is replayed; another body is 422", async () => {
    const api = await signedIn();
    const first = await api("/work-logs", { method: "POST", body: ENTRY, idempotencyKey: "k1" });
    const replay = await api("/work-logs", { method: "POST", body: ENTRY, idempotencyKey: "k1" });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("idempotent-replayed")).toBe("true");
    // The replay carries the first answer's ETag, so the app can edit the entry it made.
    expect(first.headers.get("etag")).not.toBeNull();
    expect(replay.headers.get("etag")).toBe(first.headers.get("etag"));
    expect(await replay.json()).toEqual(await first.json());
    const reused = await api("/work-logs", {
      method: "POST",
      body: { ...ENTRY, hoursWorked: 3 },
      idempotencyKey: "k1",
    });
    expect(reused.status).toBe(422);
    expect((await workLogs(api)).rows).toHaveLength(1);
    expect(server.stats().invoicingWrites).toBe(1);
  });

  it("a billed entry cannot change or go (409); a stale entry edit is 412; a missing one 404", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    const edited = await api(`/work-logs/${entry.id}`, {
      method: "PATCH",
      body: { hoursWorked: 3 },
      ifMatch: etagFor(entry.updatedAt),
    });
    expect(edited.status).toBe(200);
    const after = WorkLogEntryResponse.parse(await edited.json()).entry;
    expect(after.amount).toBe(180);
    const stale = await api(`/work-logs/${entry.id}`, {
      method: "PATCH",
      body: { hoursWorked: 4 },
      ifMatch: etagFor(entry.updatedAt),
    });
    expect(stale.status).toBe(412);

    await draftFor(api, [entry.id]);
    const billed = (await workLogs(api)).rows[0];
    const locked = await api(`/work-logs/${entry.id}`, {
      method: "PATCH",
      body: { hoursWorked: 4 },
      ifMatch: etagFor(billed?.updatedAt ?? ""),
    });
    expect(locked.status).toBe(409);
    expect((await api(`/work-logs/${entry.id}`, { method: "DELETE" })).status).toBe(409);
    expect(
      (
        await api("/work-logs/00000000-0000-4000-8000-000000000000", {
          method: "PATCH",
          body: { hoursWorked: 1 },
          ifMatch: etagFor(entry.updatedAt),
        })
      ).status,
    ).toBe(404);
  });

  it("refuses a paid date before the issue date, after today in London or not a real date, as the backend", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    const draft = await draftFor(api, [entry.id]);
    const issued = InvoiceResponse.parse(await (await act(api, draft, "issue")).json()).invoice;
    // Issued 25 Nov 2026, and the clock reads 25 Nov 2026.
    for (const paidDate of ["2026-11-24", "2026-11-26", "2026-11-31"]) {
      expect((await act(api, issued, "mark-paid", { paidDate })).status).toBe(400);
    }
    expect((await act(api, issued, "mark-paid", { paidDate: "2026-11-25" })).status).toBe(200);
  });

  it("moves a paid date with its Self Assessment record, and takes both back when not paid", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    const draft = await draftFor(api, [entry.id]);
    const issued = await invoiceOf(await act(api, draft, "issue"));
    expect((await act(api, issued, "mark-unpaid")).status).toBe(409);
    const paid = await invoiceOf(await act(api, issued, "mark-paid", { paidDate: "2026-11-25" }));
    const synced = await invoiceOf(await act(api, paid, "sync-to-tax"));
    const recordDates = async () => {
      const dates: Array<string> = [];
      for (const cursor of ["", "?cursor=1", "?cursor=2"]) {
        const rows = TaxRecordListResponse.parse(await (await api(`/tax-records${cursor}`)).json());
        dates.push(...rows.filter((r) => r.id === synced.taxRecordId).map((r) => r.date));
      }
      return dates;
    };
    expect(await recordDates()).toEqual(["2026-11-25"]);

    const early = await act(api, synced, "change-paid-date", { paidDate: "2026-11-24" });
    expect(early.status).toBe(400);
    const back = await invoiceOf(await act(api, synced, "mark-unpaid"));
    expect(back).toMatchObject({ status: "issued", paidDate: null, taxRecordId: null });
    expect(await recordDates()).toEqual([]);
  });

  it("keeps an invoice's own number, once, and leaves the sequence where it was", async () => {
    const api = await signedIn();
    const [first, second, third] = [await addEntry(api), await addEntry(api), await addEntry(api)];
    const create = (entryId: string, invoiceNumber?: string) =>
      api("/invoices", {
        method: "POST",
        body: {
          workLogEntryIds: [entryId],
          clientName: "Harbour Books",
          issueDate: "2026-11-25",
          ...(invoiceNumber !== undefined && { invoiceNumber }),
        },
        idempotencyKey: `${entryId}-${invoiceNumber}`,
      });
    expect((await create(first.id, "INV-0001")).status).toBe(201);
    expect((await create(second.id, "inv-0001")).status).toBe(409);
    const next = InvoiceResponse.parse(await (await create(third.id)).json()).invoice;
    expect(next.invoiceNumber).toBe("INV-0002");
  });

  it("the transitions keep the backend's state rules, and voiding unlinks the entries", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    const draft = await draftFor(api, [entry.id], 20);
    expect(draft).toMatchObject({ subtotal: 120, vatAmount: 24, total: 144 });

    expect((await act(api, draft, "mark-paid", { paidDate: "2026-11-25" })).status).toBe(409);
    expect((await act(api, draft, "sync-to-tax")).status).toBe(409);
    expect((await act(api, draft, "issue", { extra: true })).status).toBe(400);

    const voided = InvoiceResponse.parse(await (await act(api, draft, "void")).json()).invoice;
    expect(voided).toMatchObject({
      status: "void",
      lineCount: 1,
      total: 144,
      entries: [],
      voidedLines: [expect.objectContaining({ amount: 120 })],
    });
    expect((await workLogs(api)).rows[0]?.invoiceId).toBeNull();
    expect((await act(api, voided, "issue")).status).toBe(409);
    // A stale version is 412, after the row is found.
    expect((await act(api, draft, "void")).status).toBe(412);
  });

  it("deletes a draft only, and its entries become unbilled again", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    const draft = await draftFor(api, [entry.id]);
    const deleted = await api(`/invoices/${draft.id}`, { method: "DELETE" });
    expect(DeleteInvoiceResponse.parse(await deleted.json())).toEqual({ id: draft.id });
    expect((await workLogs(api)).rows[0]?.invoiceId).toBeNull();

    const second = await draftFor(api, [entry.id]);
    expect(second.invoiceNumber).toBe("INV-0002");
    const issued = InvoiceResponse.parse(await (await act(api, second, "issue")).json()).invoice;
    expect((await api(`/invoices/${issued.id}`, { method: "DELETE" })).status).toBe(409);
  });

  it("editing a draft's entries gives each relinked entry a new version", async () => {
    const api = await signedIn();
    const first = await addEntry(api);
    const second = await addEntry(api, { ...ENTRY, description: "Second" });
    const draft = await draftFor(api, [first.id]);
    const linked = (await workLogs(api)).rows;
    const before = new Map(linked.map((e) => [e.id, e.updatedAt]));

    const res = await api(`/invoices/${draft.id}`, {
      method: "PATCH",
      body: { workLogEntryIds: [second.id] },
      ifMatch: etagFor(draft.updatedAt),
    });
    expect(res.status).toBe(200);
    const after = new Map((await workLogs(api)).rows.map((e) => [e.id, e]));
    expect(after.get(first.id)?.invoiceId).toBeNull();
    expect(after.get(second.id)?.invoiceId).toBe(draft.id);
    for (const id of [first.id, second.id]) {
      expect(Date.parse(after.get(id)?.updatedAt ?? "")).toBeGreaterThan(
        Date.parse(before.get(id) ?? ""),
      );
    }
    // The old version of a relinked entry is stale now.
    const stale = await api(`/work-logs/${first.id}`, {
      method: "PATCH",
      body: { description: "Edited" },
      ifMatch: etagFor(before.get(first.id) ?? ""),
    });
    expect(stale.status).toBe(412);
  });

  it("entries already on an invoice cannot go on another (409)", async () => {
    const api = await signedIn();
    const entry = await addEntry(api);
    await draftFor(api, [entry.id]);
    const res = await api("/invoices", {
      method: "POST",
      body: { workLogEntryIds: [entry.id], clientName: "Other", issueDate: "2026-11-25" },
      idempotencyKey: "other",
    });
    expect(res.status).toBe(409);
  });

  it("answers 503 while the data is unavailable, and 401 without a sign-in", async () => {
    const api = await signedIn();
    server.setScenario({ data: "unavailable" });
    expect((await api("/invoices")).status).toBe(503);
    expect((await fetch(`${server.origin}/v1/invoices`)).status).toBe(401);
  });
});
