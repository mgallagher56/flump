import { CreateWorkLogEntryRequest, UpdateWorkLogEntryRequest } from "@flump/api-contract";
import type { InvoiceDto, InvoicingSettingsDto, WorkLogEntryDto } from "@flump/api-contract";
import { selectInvoicingPage } from "@flump/finance-engine/invoicing";
import { dark, light } from "@flump/tokens/native";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import { Alert, Linking } from "react-native";
import { OFFLINE_HEADING } from "../../copy/auth";
import { CHECK_IN } from "../../copy/checkIn";
import { WORK_LOG_FORM } from "../../copy/invoicing";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { SELF_EMPLOYED, taxRecord } from "../../features/tax/selfAssessmentTestData";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Invoicing } from "./Invoicing";

const TODAY_ISO = "2026-11-21";
const FIXED_NOW = () => new Date("2026-11-21T12:00:00.000Z");

const WEBSITE_LINK = { url: "https://app.test.invalid/app/invoicing", exact: true } as const;

const SETTINGS: InvoicingSettingsDto = {
  id: "11111111-1111-4111-8111-111111111111",
  defaultHourlyRate: 80,
  businessName: "Studio North Ltd",
  businessAddress: "14 King Street, Manchester",
  businessEmail: "billing@studionorth.example",
  vatNumber: "GB123456789",
  invoicePrefix: "INV-",
  nextInvoiceSequence: 5,
  defaultPaymentTermsDays: 30,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-15T10:00:00.000Z",
};

const ENTRY_UNBILLED_1: WorkLogEntryDto = {
  id: "22222222-2222-4222-8222-222222222201",
  date: "2026-11-18",
  description: "Frontend accessibility pass",
  hoursWorked: 10,
  hourlyRate: 62.5,
  amount: 625,
  clientName: "Britannia Media Ltd",
  incomeSource: "self-employed",
  invoiceId: null,
  notes: null,
  createdAt: "2026-11-18T17:00:00.000Z",
  updatedAt: "2026-11-18T17:00:00.000Z",
};

const ENTRY_UNBILLED_2: WorkLogEntryDto = {
  id: "22222222-2222-4222-8222-222222222202",
  date: "2026-11-19",
  description: "Backend contract wiring",
  hoursWorked: 5.5,
  hourlyRate: 80,
  amount: 440,
  clientName: null,
  incomeSource: "self-employed",
  invoiceId: null,
  notes: null,
  createdAt: "2026-11-19T17:00:00.000Z",
  updatedAt: "2026-11-19T17:00:00.000Z",
};

const ENTRY_BILLED_3: WorkLogEntryDto = {
  id: "22222222-2222-4222-8222-222222222203",
  date: "2026-11-05",
  description: "Discovery workshop",
  hoursWorked: 5,
  hourlyRate: 80,
  amount: 400,
  clientName: "Albion Retail",
  incomeSource: "self-employed",
  invoiceId: "33333333-3333-4333-8333-333333333302",
  notes: null,
  createdAt: "2026-11-05T17:00:00.000Z",
  updatedAt: "2026-11-05T17:00:00.000Z",
};

const WORK_LOGS: Array<WorkLogEntryDto> = [ENTRY_UNBILLED_1, ENTRY_UNBILLED_2, ENTRY_BILLED_3];

const INVOICES: Array<InvoiceDto> = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    invoiceNumber: "INV-0001",
    status: "draft",
    clientName: "Draft Client Co",
    clientEmail: null,
    clientAddress: null,
    issueDate: "2026-11-15",
    dueDate: "2026-12-15",
    paidDate: null,
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 3.33,
    subtotal: 333.33,
    vatRatePct: null,
    vatAmount: 0,
    total: 333.33,
    notes: null,
    taxRecordId: null,
    entries: [],
    createdAt: "2026-11-15T09:00:00.000Z",
    updatedAt: "2026-11-15T09:00:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    invoiceNumber: "INV-0002",
    status: "issued",
    clientName: "Albion Retail",
    clientEmail: "finance@albion.example",
    clientAddress: null,
    issueDate: "2026-11-06",
    dueDate: "2026-12-06",
    paidDate: null,
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 5,
    subtotal: 400,
    vatRatePct: 20,
    vatAmount: 80,
    total: 480,
    notes: null,
    taxRecordId: null,
    entries: [ENTRY_BILLED_3],
    createdAt: "2026-11-06T09:00:00.000Z",
    updatedAt: "2026-11-06T09:00:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    invoiceNumber: "INV-0003",
    status: "paid",
    clientName: "Northumbrian Co",
    clientEmail: null,
    clientAddress: null,
    issueDate: "2026-10-10",
    dueDate: "2026-11-09",
    paidDate: "2026-11-20",
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 12.5,
    subtotal: 1000,
    vatRatePct: 20,
    vatAmount: 200,
    total: 1200,
    notes: null,
    taxRecordId: null,
    entries: [],
    createdAt: "2026-10-10T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333304",
    invoiceNumber: "INV-0004",
    status: "void",
    clientName: "Cancelled Client",
    clientEmail: null,
    clientAddress: null,
    issueDate: "2026-10-01",
    dueDate: "2026-10-31",
    paidDate: null,
    taxYear: "2026/27",
    lineCount: 0,
    totalHours: 0,
    subtotal: 500,
    vatRatePct: null,
    vatAmount: 0,
    total: 500,
    notes: null,
    taxRecordId: null,
    entries: [],
    createdAt: "2026-10-01T09:00:00.000Z",
    updatedAt: "2026-10-05T09:00:00.000Z",
  },
];

function routesFor({
  settings = SETTINGS,
  workLogs = WORK_LOGS,
  invoices = INVOICES,
  overrides = {},
}: {
  settings?: InvoicingSettingsDto;
  workLogs?: ReadonlyArray<WorkLogEntryDto>;
  invoices?: ReadonlyArray<InvoiceDto>;
  overrides?: Record<string, FakeRoute>;
} = {}) {
  return {
    "GET /invoicing/settings": () => ({ settings }),
    "GET /work-logs": () => fakePage({ entries: workLogs, nextCursor: null }, null),
    "GET /invoices": () => fakePage({ invoices, nextCursor: null }, null),
    "GET /user-profile": () => SELF_EMPLOYED,
    "GET /tax-records": () => [
      taxRecord({ id: "00000000-0000-4000-8000-000000000001", amount: 2000 }),
    ],
    "GET /accounts": () => [],
    ...overrides,
  };
}

async function renderInvoicing(
  api: ReturnType<typeof fakeApi>,
  { offline = false, scheme = "light" }: { offline?: boolean; scheme?: "light" | "dark" } = {},
) {
  const queryClient = testQueryClient();
  const build = (isOffline: boolean) => {
    const shell: Shell = {
      offline: isOffline,
      signOut: jest.fn(),
      retry: jest.fn(),
      marketingOrigin: "https://m.test.invalid",
      webAppOrigin: "https://app.test.invalid",
    };
    return withApi(
      <ThemeProvider scheme={scheme}>
        <ShellContext.Provider value={shell}>
          <Invoicing
            onSignOut={shell.signOut}
            marketingOrigin="https://m.test.invalid"
            websiteLink={WEBSITE_LINK}
            now={FIXED_NOW}
          />
        </ShellContext.Provider>
      </ThemeProvider>,
      api.client,
      queryClient,
    ).ui;
  };
  const view = await render(build(offline));
  return {
    queryClient,
    setOffline: (next: boolean) => view.rerender(build(next)),
  };
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

/** The rendered tree as text, skipping React's owner links and repeated objects (no cycles). */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "_owner") {
      return;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) {
        return;
      }
      seen.add(value);
    }
    return value;
  });
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

beforeAll(async () => {
  await renderInvoicing(fakeApi(routesFor()));
  await screen.findByTestId("invoicing-strip");
  await screen.unmount();
}, 30_000);

describe("Invoicing screen (S23 PR B2)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("matches web's KPI strip figures and work log rows by hand on a mixed invoice fixture, with no HeroFigure or red token", async () => {
    /**
     * By hand:
     * - Unbilled hours: 10 + 5.5 = 15.50 hrs across 2 unbilled entries
     * - Unbilled amount: (10 * 62.5) + (5.5 * 80) = 625 + 440 = £1,065
     * - Outstanding invoices (issued only, excluding draft £333.33, paid £1,200, void £500): £480 (1 issued)
     * - Paid in 2026/27 (paid invoice INV-0003): £1,200 total, £1,000 before VAT across 1 paid
     * - Void invoice INV-0004 unlinks entries (entries: []), does not enter outstanding or paid KPIs
     * - Total invoice count: 4 ("Invoices (4)")
     */
    const expected = selectInvoicingPage(SETTINGS, WORK_LOGS, INVOICES, TODAY_ISO);
    expect(expected.kpiItems).toEqual([
      { key: "unbilled-hours", hours: 15.5, hoursFormatted: "15.50", entryCount: 2 },
      { key: "unbilled-amount", amount: 1065, fractionDigits: 0 },
      { key: "outstanding-invoices", amount: 480, fractionDigits: 0, issuedCount: 1 },
      {
        key: "paid-in-tax-year",
        taxYear: "2026/27",
        amount: 1200,
        fractionDigits: 0,
        subtotal: 1000,
        subtotalFractionDigits: 0,
        paidCount: 1,
      },
    ]);

    for (const scheme of ["light", "dark"] as const) {
      await renderInvoicing(fakeApi(routesFor()), { scheme });
      expect(await screen.findByTestId("invoicing-strip")).toBeOnTheScreen();

      // Ruling 2: no HeroFigure on this screen.
      expect(screen.queryByTestId("hero-figure")).toBeNull();

      // All 4 KPI strip items
      expect(
        screen.getByLabelText("Unbilled hours, 15.50 hrs, 2 unbilled entries"),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Unbilled amount, £1,065, Ready to add to a draft invoice"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Outstanding invoices, £480, 1 issued")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Paid in 2026/27, £1,200, £1,000 before VAT across 1 paid"),
      ).toBeOnTheScreen();

      // MTD notice under the strip
      expect(screen.getByTestId("mtd-notice")).toBeOnTheScreen();

      // Section choice
      expect(screen.getByRole("radio", { name: "Invoices (4)" })).toBeOnTheScreen();

      // Rows match web's formatted dates, Not set client, amounts, and billed lock
      const unbilled = screen.getByTestId("work-log-list-row-22222222-2222-4222-8222-222222222201");
      expect(within(unbilled).getByText("Date: 18 Nov 2026")).toBeOnTheScreen();
      expect(within(unbilled).getByText("Client: Britannia Media Ltd")).toBeOnTheScreen();
      expect(within(unbilled).getByText("£625")).toBeOnTheScreen();

      const noClient = screen.getByTestId("work-log-list-row-22222222-2222-4222-8222-222222222202");
      expect(within(noClient).getByText("Client: Not set")).toBeOnTheScreen();
      expect(within(noClient).getByText("£440")).toBeOnTheScreen();

      const billed = screen.getByTestId("work-log-list-row-22222222-2222-4222-8222-222222222203");
      expect(within(billed).getByText("Locked on invoice")).toBeOnTheScreen();
      expect(
        screen.queryByTestId("work-log-list-edit-22222222-2222-4222-8222-222222222203"),
      ).toBeNull();
      expect(
        screen.queryByTestId("work-log-list-delete-22222222-2222-4222-8222-222222222203"),
      ).toBeNull();

      // No red token in resting light or dark trees
      const tokens = scheme === "light" ? light : dark;
      const serialized = treeText();
      expect(serialized).not.toContain(tokens.colors["status.danger.text"]);
      expect(serialized).not.toContain(tokens.colors["status.danger.bg"]);
      expect(serialized).not.toContain(tokens.colors["status.danger.border"]);
      expect(serialized).not.toContain(tokens.colors["status.danger.solid"]);

      await screen.unmount();
    }
  });

  it("shows skeleton only after 200ms while loading, and loads normally even if MTD reads fail", async () => {
    let resolveSettings!: (v: unknown) => void;
    const pendingApi = fakeApi(
      routesFor({
        overrides: {
          "GET /invoicing/settings": () =>
            new Promise((resolve) => {
              resolveSettings = resolve;
            }),
          "GET /tax-records": () => fail("unavailable", 503),
        },
      }),
    );

    await renderInvoicing(pendingApi);
    expect(screen.queryByTestId("invoicing-loading")).toBeNull();

    await act(async () => jest.advanceTimersByTimeAsync(200));
    expect(screen.getByTestId("invoicing-loading", { includeHiddenElements: true })).toBeTruthy();

    resolveSettings({ settings: SETTINGS });
    await settle();
    expect(await screen.findByTestId("invoicing-strip")).toBeOnTheScreen();
    expect(screen.queryByTestId("mtd-notice")).toBeNull();
  });

  it.each(["GET /invoicing/settings", "GET /work-logs", "GET /invoices"] as const)(
    "a failed %s shows ErrorState with Try again and never empty state or £0",
    async (failingRoute) => {
      const api = fakeApi(
        routesFor({
          overrides: { [failingRoute]: () => fail("unavailable", 503) },
        }),
      );
      await renderInvoicing(api);
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("invoicing-error")).toBeOnTheScreen();
      expect(screen.getByTestId("invoicing-retry")).toBeOnTheScreen();
      expect(screen.queryByText(/No work log entries match/)).toBeNull();
      expect(screen.queryByText("£0")).toBeNull();
    },
  );

  it("shows outOfStep error body on bad-response and TermsRequired on terms_not_accepted", async () => {
    await renderInvoicing(
      fakeApi(
        routesFor({
          overrides: { "GET /work-logs": () => fail("bad-response", 200) },
        }),
      ),
    );
    await settle();
    expect(screen.getByTestId("invoicing-error")).toBeOnTheScreen();
    expect(screen.getByText(CHECK_IN.loadErrorOutOfStepBody)).toBeOnTheScreen();

    await screen.unmount();
    await renderInvoicing(
      fakeApi(
        routesFor({
          overrides: {
            "GET /invoicing/settings": () => fail("forbidden", 403, "terms_not_accepted"),
          },
        }),
      ),
    );
    await settle();
    expect(screen.getByTestId("terms-open-website")).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing")).toBeNull();
  });

  it("switches to Invoices and Invoicing settings placeholder sections and opens the website", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await screen.findByTestId("invoicing-strip");

    await user().press(screen.getByRole("radio", { name: "Invoices (4)" }));
    expect(
      screen.getByText("Manage draft invoices, issue finalised bills, and record client payments."),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId("invoicing-invoices-website"));
    expect(Linking.openURL).toHaveBeenCalledWith("https://app.test.invalid/app/invoicing");

    await user().press(screen.getByRole("radio", { name: "Invoicing settings" }));
    expect(
      screen.getByText(
        "Set your default hourly rate, business details, VAT number, and invoice numbering.",
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId("invoicing-settings-website"));
    expect(Linking.openURL).toHaveBeenCalledTimes(2);
  });

  it("starts add form with empty rate and Line amount: Not set when no default rate is saved, and reuses one Idempotency-Key across retry", async () => {
    jest
      .spyOn(Crypto, "randomUUID")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000801")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000802");

    let logs = [...WORK_LOGS];
    let attempts = 0;
    const post = jest.fn((body: unknown) => {
      attempts += 1;
      if (attempts === 1) {
        fail("unavailable", 503);
      }
      const parsed = CreateWorkLogEntryRequest.parse(body);
      const created: WorkLogEntryDto = {
        id: "22222222-2222-4222-8222-222222222299",
        date: parsed.date,
        description: parsed.description,
        hoursWorked: parsed.hoursWorked,
        hourlyRate: parsed.hourlyRate,
        amount: parsed.hoursWorked * parsed.hourlyRate,
        clientName: parsed.clientName ?? null,
        incomeSource: "self-employed",
        invoiceId: null,
        notes: null,
        createdAt: "2026-11-21T10:00:00.000Z",
        updatedAt: "2026-11-21T10:00:00.000Z",
      };
      logs = [created, ...logs];
      return { entry: created };
    });

    const api = fakeApi(
      routesFor({
        settings: { ...SETTINGS, defaultHourlyRate: null },
        overrides: {
          "GET /work-logs": () => fakePage({ entries: logs, nextCursor: null }, null),
          "POST /work-logs": post,
        },
      }),
    );

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");

    await user().press(screen.getByTestId("invoicing-add-work-log"));
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("work-log-entry-form-rate").props.value).toBe("");
    expect(screen.getByText("Line amount: Not set")).toBeOnTheScreen();

    await user().type(screen.getByTestId("work-log-entry-form-description"), "Schema audit");
    await user().clear(screen.getByTestId("work-log-entry-form-hours"));
    await user().type(screen.getByTestId("work-log-entry-form-hours"), "2");
    await user().type(screen.getByTestId("work-log-entry-form-rate"), "75");
    expect(screen.getByText("Line amount: £150")).toBeOnTheScreen();

    // First submit fails (503) -> error shown, sheet stays open
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(screen.getByText(WORK_LOG_FORM.addFailed)).toBeOnTheScreen();

    // Retry same entry -> reuses original Idempotency-Key
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    const posts = api.calls.filter((c) => c.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.idempotencyKey).toBe("00000000-0000-4000-8000-000000000801");
    expect(posts[1]?.idempotencyKey).toBe("00000000-0000-4000-8000-000000000801");
    expect(screen.getByText("Work entry added")).toBeOnTheScreen();
    expect(screen.getByText("Schema audit")).toBeOnTheScreen();
  });

  it("an unknown add outcome never claims nothing changed, and the sheet keeps one Idempotency-Key until a definite answer, even after a field changes", async () => {
    jest
      .spyOn(Crypto, "randomUUID")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000811")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000812");
    let attempts = 0;
    const post = jest.fn((body: unknown) => {
      attempts += 1;
      if (attempts === 1) {
        fail("unavailable", 503);
      }
      if (attempts === 2) {
        fail("client", 400, "bad_request");
      }
      const parsed = CreateWorkLogEntryRequest.parse(body);
      return {
        entry: {
          ...ENTRY_UNBILLED_2,
          id: "22222222-2222-4222-8222-222222222298",
          description: parsed.description,
        },
      };
    });
    const api = fakeApi(routesFor({ overrides: { "POST /work-logs": post } }));

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");
    await user().press(screen.getByTestId("invoicing-add-work-log"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Schema audit");

    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(screen.getByText(WORK_LOG_FORM.addFailed)).toBeOnTheScreen();
    expect(WORK_LOG_FORM.addFailed).not.toMatch(/Nothing has changed/);

    // A field changes after the unknown outcome: the retry still carries the same key.
    await user().type(screen.getByTestId("work-log-entry-form-description"), " v2");
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(screen.getByText(WORK_LOG_FORM.refused)).toBeOnTheScreen();

    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(screen.getByText("Work entry added")).toBeOnTheScreen();
    expect(api.calls.filter((c) => c.method === "POST").map((c) => c.idempotencyKey)).toEqual([
      "00000000-0000-4000-8000-000000000811",
      "00000000-0000-4000-8000-000000000811",
      "00000000-0000-4000-8000-000000000811",
    ]);

    // A new sheet opening takes a new key.
    await user().press(screen.getByTestId("invoicing-add-work-log"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Next job");
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(api.calls.filter((c) => c.method === "POST").at(-1)?.idempotencyKey).toBe(
      "00000000-0000-4000-8000-000000000812",
    );
  });

  it("a payload the contract refuses before sending shows a line that claims no reload, and sends nothing", async () => {
    const api = fakeApi(routesFor());
    jest
      .spyOn(CreateWorkLogEntryRequest, "safeParse")
      .mockReturnValueOnce(CreateWorkLogEntryRequest.safeParse({}));

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");
    await user().press(screen.getByTestId("invoicing-add-work-log"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Schema audit");
    const readsBefore = api.calls.length;
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();

    expect(screen.getByText(WORK_LOG_FORM.invalid)).toBeOnTheScreen();
    expect(WORK_LOG_FORM.invalid).not.toMatch(/loaded/);
    expect(api.calls.slice(readsBefore)).toEqual([]);
  });

  it("412 on edit reads lists again, keeps typed values, shows CONFLICT_MESSAGE, and sends fresh If-Match on retry", async () => {
    let currentEntry: WorkLogEntryDto = { ...ENTRY_UNBILLED_1 };
    let patchCount = 0;
    const patch = jest.fn((body: unknown) => {
      patchCount += 1;
      if (patchCount === 1) {
        currentEntry = {
          ...currentEntry,
          description: "Changed elsewhere",
          updatedAt: "2026-11-21T11:00:00.000Z",
        };
        fail("client", 412);
      }
      const parsed = UpdateWorkLogEntryRequest.parse(body);
      currentEntry = {
        ...currentEntry,
        description: parsed.description ?? currentEntry.description,
        hoursWorked: parsed.hoursWorked ?? currentEntry.hoursWorked,
        hourlyRate: parsed.hourlyRate ?? currentEntry.hourlyRate,
        amount:
          (parsed.hoursWorked ?? currentEntry.hoursWorked) *
          (parsed.hourlyRate ?? currentEntry.hourlyRate),
        updatedAt: "2026-11-21T12:00:00.000Z",
      };
      return { entry: currentEntry };
    });

    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /work-logs": () =>
            fakePage(
              { entries: [currentEntry, ENTRY_UNBILLED_2, ENTRY_BILLED_3], nextCursor: null },
              null,
            ),
          [`PATCH /work-logs/${ENTRY_UNBILLED_1.id}`]: patch,
        },
      }),
    );

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");

    await user().press(screen.getByTestId(`work-log-list-edit-${ENTRY_UNBILLED_1.id}`));
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
    // Edit form has 3 fields only (no date or client)
    expect(screen.queryByTestId("work-log-entry-form-date")).toBeNull();
    expect(screen.queryByTestId("work-log-entry-form-client")).toBeNull();

    await user().clear(screen.getByTestId("work-log-entry-form-description"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "My typed edit");
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();

    // Typed value preserved + CONFLICT_MESSAGE shown + lists re-read
    expect(screen.getByTestId("work-log-entry-form-description").props.value).toBe("My typed edit");
    expect(screen.getByText(WORK_LOG_FORM.conflict)).toBeOnTheScreen();

    // Saving again sends the refreshed If-Match
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    const patches = api.calls.filter((c) => c.method === "PATCH");
    expect(patches).toHaveLength(2);
    expect(patches[0]?.ifMatch).toBe(`"${ENTRY_UNBILLED_1.updatedAt}"`);
    expect(patches[1]?.ifMatch).toBe('"2026-11-21T11:00:00.000Z"');
    expect(screen.getByText("Saved")).toBeOnTheScreen();
  });

  it("an edit sheet whose entry is billed elsewhere closes after the read again, with a plain line", async () => {
    let currentEntry: WorkLogEntryDto = { ...ENTRY_UNBILLED_1 };
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /work-logs": () =>
            fakePage(
              { entries: [currentEntry, ENTRY_UNBILLED_2, ENTRY_BILLED_3], nextCursor: null },
              null,
            ),
          [`PATCH /work-logs/${ENTRY_UNBILLED_1.id}`]: () => {
            currentEntry = {
              ...currentEntry,
              invoiceId: ENTRY_BILLED_3.invoiceId,
              updatedAt: "2026-11-21T11:00:00.000Z",
            };
            return fail("client", 409, "entry_locked");
          },
        },
      }),
    );

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");
    await user().press(screen.getByTestId(`work-log-list-edit-${ENTRY_UNBILLED_1.id}`));
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();

    expect(screen.queryByTestId("work-log-sheet")).toBeNull();
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(
      WORK_LOG_FORM.lockedElsewhere,
    );
    expect(screen.getByTestId(`work-log-list-locked-${ENTRY_UNBILLED_1.id}`)).toBeOnTheScreen();
  });

  it("409 and 400 show the plain mobile refusal line (never server detail text) and read lists again", async () => {
    const api = fakeApi(
      routesFor({
        overrides: {
          [`PATCH /work-logs/${ENTRY_UNBILLED_1.id}`]: () => fail("client", 409, "entry_locked"),
          [`DELETE /work-logs/${ENTRY_UNBILLED_1.id}`]: () => fail("client", 400, "bad_request"),
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");

    // 409 on edit
    await user().press(screen.getByTestId(`work-log-list-edit-${ENTRY_UNBILLED_1.id}`));
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(screen.getByText(WORK_LOG_FORM.refused)).toBeOnTheScreen();
    expect(screen.queryByText(/entry_locked/)).toBeNull();
    await user().press(screen.getByTestId("work-log-entry-form-cancel"));

    // 400 on delete (confirmed via ConfirmDialog)
    await user().press(screen.getByTestId(`work-log-list-delete-${ENTRY_UNBILLED_1.id}`));
    await settle();
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(WORK_LOG_FORM.refused);
    expect(screen.queryByText(/bad_request/)).toBeNull();
  });

  it("delete waits for ConfirmDialog and sends DELETE with If-Match only when confirmed", async () => {
    let logs = [...WORK_LOGS];
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /work-logs": () => fakePage({ entries: logs, nextCursor: null }, null),
          [`DELETE /work-logs/${ENTRY_UNBILLED_1.id}`]: () => {
            logs = logs.filter((e) => e.id !== ENTRY_UNBILLED_1.id);
            return { id: ENTRY_UNBILLED_1.id };
          },
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");

    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");

    // Cancel first -> no DELETE sent
    alertSpy.mockImplementationOnce((_t, _m, buttons) => {
      buttons?.[0]?.onPress?.();
    });
    await user().press(screen.getByTestId(`work-log-list-delete-${ENTRY_UNBILLED_1.id}`));
    await settle();
    expect(api.calls.filter((c) => c.method === "DELETE")).toHaveLength(0);

    // Confirm second -> DELETE sent with If-Match
    alertSpy.mockImplementationOnce((_t, _m, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    await user().press(screen.getByTestId(`work-log-list-delete-${ENTRY_UNBILLED_1.id}`));
    await settle();
    const deletes = api.calls.filter((c) => c.method === "DELETE");
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.ifMatch).toBe(`"${ENTRY_UNBILLED_1.updatedAt}"`);
    expect(screen.getByText("Work entry deleted")).toBeOnTheScreen();
  });

  it("offline shows Offline with no reads, and an open sheet keeps typed values while hiding writes", async () => {
    const offlineApi = fakeApi(routesFor());
    await renderInvoicing(offlineApi, { offline: true });
    expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(offlineApi.calls).toEqual([]);
    await screen.unmount();

    const api = fakeApi(routesFor());
    const { setOffline } = await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");

    await user().press(screen.getByTestId("invoicing-add-work-log"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Kept offline draft");

    await setOffline(true);
    await settle();

    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
    expect(screen.getByTestId("work-log-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("work-log-entry-form-description").props.value).toBe(
      "Kept offline draft",
    );
    expect(screen.getByTestId("work-log-entry-form-offline")).toHaveTextContent(
      SAVE_NEEDS_CONNECTION,
    );
    expect(screen.queryByTestId("invoicing-add-work-log")).toBeNull();
    expect(screen.queryByTestId(`work-log-list-edit-${ENTRY_UNBILLED_1.id}`)).toBeNull();
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });
});
