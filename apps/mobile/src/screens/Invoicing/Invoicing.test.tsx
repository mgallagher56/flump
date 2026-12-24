import {
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  MarkInvoicePaidRequest,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
} from "@flump/api-contract";
import type { InvoiceDto, InvoicingSettingsDto, WorkLogEntryDto } from "@flump/api-contract";
import { SECTION_INTRO_COPY } from "@flump/copy/intro";
import {
  INVOICE_CARD,
  DRAFT_INVOICE_FORM,
  INVOICE_ACTIONS,
  INVOICING_SETTINGS_FORM,
  WORK_LOG_FORM,
} from "@flump/copy/invoicing";
import {
  buildInvoicesCsvExport,
  buildWorkLogsCsvExport,
  INVOICE_REFUSALS,
  INVOICE_RESTORE_REFUSALS,
  INVOICING_FIELD_MESSAGES,
  selectInvoicingPage,
} from "@flump/finance-engine/invoicing";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";
import type { ReactNode } from "react";
import { Alert, Dimensions, Linking, ScrollView } from "react-native";
import { OFFLINE_HEADING } from "../../copy/auth";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION, SAVED_FIGURES } from "../../copy/offline";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { AppWorkLogEntryList } from "../../data/invoicing";
import type { CsvShareDeps, PdfShareDeps } from "../../data/invoicingExport";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { useTaxRecordWrites } from "../../data/taxRecords";
import type { TaxRecordWrites } from "../../data/taxRecords";
import { SELF_EMPLOYED, taxRecord } from "../../features/tax/selfAssessmentTestData";
import { InvoicingReading } from "../../navigation/sectionPages";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { savedFrom } from "../../testing/bodies";
import { hostElements, propHandler } from "../../testing/hostTree";
import { memoryCsvShare } from "../../testing/memoryCsvShare";
import { memoryPdfShare } from "../../testing/memoryPdfShare";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { styleOf } from "../../testing/pageLayout";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { isStyle, viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Invoicing } from "./Invoicing";

const TODAY_ISO = "2026-11-21";
const FIXED_NOW = () => new Date("2026-11-21T12:00:00.000Z");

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
    voidedLines: null,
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
    voidedLines: null,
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
    voidedLines: null,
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
    voidedLines: null,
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
    "GET /work-timer": () => ({ timer: null }),
    ...overrides,
  };
}

async function renderInvoicing(
  api: ReturnType<typeof fakeApi>,
  {
    offline = false,
    scheme = "light",
    extra = null,
    csvShare,
    pdfShare,
    logRequest,
  }: {
    logRequest?: string;
    offline?: boolean;
    scheme?: "light" | "dark";
    extra?: ReactNode;
    csvShare?: CsvShareDeps;
    pdfShare?: PdfShareDeps;
  } = {},
) {
  const queryClient = testQueryClient();
  const onOpenSelfAssessment = jest.fn();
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
            onOpenSelfAssessment={onOpenSelfAssessment}
            logRequest={logRequest}
            now={FIXED_NOW}
            csvShare={csvShare}
            pdfShare={pdfShare}
          />
          {extra}
        </ShellContext.Provider>
      </ThemeProvider>,
      api.client,
      queryClient,
    ).ui;
  };
  const view = await render(build(offline));
  return {
    queryClient,
    onOpenSelfAssessment,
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

const shareButton = () => screen.getByTestId("invoice-preview-share-pdf");
const chooseWorkClient = async (name: string) => {
  await user().press(screen.getByTestId("draft-invoice-form-work-filters-client"));
  await user().press(screen.getByRole("radio", { name }));
};
const sharePdf = async (number: string) => {
  await user().press(screen.getByLabelText(`Preview invoice ${number}`));
  await user().press(shareButton());
};
/** Holds the Self Assessment record writes, from the same query client as the screen. */
function TaxRecordWritesProbe({ onWrites }: { onWrites: (writes: TaxRecordWrites) => void }) {
  onWrites(useTaxRecordWrites());
  return null;
}

/** A dialog's buttons, kept unanswered. */
interface HeldAlert {
  buttons?: Parameters<typeof Alert.alert>[2];
}

/** Keeps the dialog's buttons without answering, so a test can press one later. */
const holdAlert = (alertSpy: jest.SpiedFunction<typeof Alert.alert>) => {
  const held: HeldAlert = {};
  alertSpy.mockImplementationOnce((_t, _m, buttons) => {
    held.buttons = buttons;
  });
  return held;
};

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
     * - On drafts, before VAT: £333.33 on 1 draft invoice
     * - Outstanding invoices (issued only, excluding draft £333.33, paid £1,200, void £500): £480 (1 issued)
     * - Paid in 2026/27 (paid invoice INV-0003): £1,200 total, £1,000 before VAT across 1 paid
     * - Void invoice INV-0004 unlinks entries (entries: []), does not enter outstanding or paid KPIs
     * - Total invoice count: 4 ("Invoices (4)")
     */
    const expected = selectInvoicingPage(SETTINGS, WORK_LOGS, INVOICES, TODAY_ISO);
    expect(expected.kpiItems).toEqual([
      { key: "unbilled-hours", hours: 15.5, hoursFormatted: "15.50", entryCount: 2 },
      {
        key: "unbilled-amount",
        amount: 1065,
        fractionDigits: 0,
        draftAmount: 333.33,
        draftFractionDigits: 2,
        draftCount: 1,
      },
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
        screen.getByLabelText("Unbilled amount, £1,065, Plus £333.33 on 1 draft invoice"),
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
    expect(screen.getByTestId("terms-required")).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing")).toBeNull();
  });

  it("switches to Invoices and to the Invoicing settings form", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await screen.findByTestId("invoicing-strip");

    await user().press(screen.getByRole("radio", { name: "Invoices (4)" }));
    expect(
      screen.getByText("Manage draft invoices, issue finalised bills, and record client payments."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing-invoices-website")).toBeNull();

    // Three names share one row: the last is drawn short and read out in full.
    const settings = screen.getByRole("radio", { name: "Invoicing settings" });
    expect(within(settings).getByText("Settings")).toBeOnTheScreen();
    await user().press(settings);
    expect(
      screen.getByText(
        "Set your default hourly rate, business details, VAT number, and invoice numbering.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("invoicing-settings-form")).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing-settings-website")).toBeNull();
  });

  it("opened from Home's Log work, starts with the add sheet open", async () => {
    await renderInvoicing(fakeApi(routesFor()), { logRequest: "1" });
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("work-log-entry-form-description")).toBeOnTheScreen();
  });

  it("first visit with the invoicing switch on: the intro shows once, and Log work opens the add sheet", async () => {
    const unseen = { ...SELF_EMPLOYED, enabledPages: ["invoicing"], introsSeen: ["tour"] };
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /user-profile": () => unseen,
          "PATCH /user-profile": (body) => savedFrom(unseen, body),
        },
      }),
    );
    await renderInvoicing(api);
    expect(
      await screen.findByRole("header", { name: SECTION_INTRO_COPY.invoicing.title }),
    ).toBeOnTheScreen();
    // What iOS calls once the intro's sheet has finished closing.
    const finishedClosing = propHandler(
      screen.getByTestId("section-intro-sheet", { includeHiddenElements: true }),
      "onDismiss",
    );
    const intro = within(
      screen.getByTestId("section-intro-sheet", { includeHiddenElements: true }),
    );
    await user().press(intro.getByRole("button", { name: SECTION_INTRO_COPY.invoicing.action }));
    await act(async () => finishedClosing());
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
    expect(api.calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([
      { introsSeen: ["tour", "invoicing"] },
    ]);
  });

  it("opened from Log work while offline, shows Offline rather than a sheet that cannot save", async () => {
    await renderInvoicing(fakeApi(routesFor()), { offline: true, logRequest: "1" });
    expect(await screen.findByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(screen.queryByTestId("work-log-sheet")).toBeNull();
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

function rowAt<T>(rows: ReadonlyArray<T>, index: number): T {
  const row = rows[index];
  if (row === undefined) {
    throw new Error(`No row ${index}`);
  }
  return row;
}

const DRAFT = rowAt(INVOICES, 0);
const ISSUED = rowAt(INVOICES, 1);
const PAID = rowAt(INVOICES, 2);
const VOID = rowAt(INVOICES, 3);
const card = (invoice: InvoiceDto) => `invoice-card-${invoice.id}`;

/** A fake invoices list that a write can change, read again on every GET. */
function liveInvoices(initial: ReadonlyArray<InvoiceDto> = INVOICES) {
  let rows = [...initial];
  return {
    get: () => fakePage({ invoices: rows, nextCursor: null }, null),
    set: (id: string, change: Partial<InvoiceDto>) => {
      rows = rows.map((row) => (row.id === id ? { ...row, ...change } : row));
      const row = rows.find((r) => r.id === id);
      return { invoice: row };
    },
    remove: (id: string) => {
      rows = rows.filter((row) => row.id !== id);
      return { id };
    },
  };
}

const openInvoices = async (count = 4) => {
  await screen.findByTestId("invoicing-strip");
  await user().press(screen.getByRole("radio", { name: `Invoices (${count})` }));
};

const answerAlert = (alertSpy: jest.SpiedFunction<typeof Alert.alert>, index: 0 | 1) =>
  alertSpy.mockImplementationOnce((_t, _m, buttons) => {
    buttons?.[index]?.onPress?.();
  });

describe("Invoicing screen: invoices (S23 PR C)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("charts what was paid each month once two months hold a paid invoice", async () => {
    const paid = rowAt(
      INVOICES.filter((i) => i.status === "paid"),
      0,
    );
    const october = {
      ...paid,
      id: "33333333-3333-4333-8333-333333333309",
      paidDate: "2026-10-31",
      total: 300.5,
    };
    await renderInvoicing(fakeApi(routesFor()));
    await openInvoices();
    expect(screen.queryByTestId("invoicing-paid-each-month")).toBeNull();
    await screen.unmount();
    await renderInvoicing(fakeApi(routesFor({ invoices: [...INVOICES, october] })));
    await openInvoices(5);
    // 1,200 in November and 300.50 in October; the issued, draft and void ones are left out.
    expect(
      screen.getByLabelText(
        "Paid each month. £1,500.50 paid from September 2026 to November 2026. The largest month was November 2026, at £1,200.00.",
      ),
    ).toBeOnTheScreen();
  });

  it("phone equals web: draft, issued, paid and void cards, with and without VAT, by hand", async () => {
    /**
     * By hand, from the stored figures (no sum is made on the phone):
     * - INV-0001 draft, no VAT: 1 item, 3.33 hrs, subtotal £333.33, total £333.33
     * - INV-0002 issued, VAT 20%: 1 item, 5.00 hrs, subtotal £400, VAT £80 (beside GB123456789),
     *   total with VAT £480
     * - INV-0003 paid, VAT 20%: 1 item, 12.50 hrs, subtotal £1,000, VAT £200, total with VAT £1,200;
     *   paid 20 Nov 2026
     * - INV-0004 void: voided before its entries were kept, so it says so, with the stored
     *   subtotal £500 and total £500
     * Actions (web's InvoicingWorkspace): draft Edit draft, Issue invoice, Delete
     * draft; issued Mark as paid, Void invoice; paid Add to Self Assessment, Change paid date,
     * Mark as not paid; void none; issued and
     * void also offer restore to draft (an icon beside the status); each card also offers Share as
     * PDF (S23 follow-ups ruling 3).
     */
    const page = selectInvoicingPage(SETTINGS, WORK_LOGS, INVOICES, TODAY_ISO);
    expect(page.invoices.map((c) => c.actions.actions)).toEqual([
      ["edit-draft", "issue", "delete-draft", "print"],
      ["mark-paid", "void", "restore-draft", "print"],
      ["sync-to-tax", "change-paid-date", "mark-unpaid", "print"],
      ["restore-draft", "print"],
    ]);

    await renderInvoicing(fakeApi(routesFor()));
    await openInvoices();

    const draft = within(screen.getByTestId(card(DRAFT)));
    expect(draft.getByText("INV-0001: Draft Client Co")).toBeOnTheScreen();
    expect(
      draft.getByText("Issue date 15 Nov 2026 · Due 15 Dec 2026 · Tax year 2026/27"),
    ).toBeTruthy();
    expect(draft.getByText("Draft")).toBeOnTheScreen();
    expect(draft.getByLabelText("Hours (1 item), 3.33 hrs")).toBeOnTheScreen();
    expect(draft.getByLabelText("Subtotal, £333.33")).toBeOnTheScreen();
    expect(draft.getByLabelText("Total, £333.33")).toBeOnTheScreen();
    expect(draft.getByText("No payment notes added.")).toBeOnTheScreen();
    for (const label of ["Edit draft", "Issue invoice", "Delete draft"]) {
      expect(draft.getByText(label)).toBeOnTheScreen();
    }

    const issued = within(screen.getByTestId(card(ISSUED)));
    expect(issued.getByText("INV-0002: Albion Retail")).toBeOnTheScreen();
    expect(issued.getByText("Issued")).toBeOnTheScreen();
    expect(issued.getByLabelText("Hours (1 item), 5.00 hrs")).toBeOnTheScreen();
    expect(issued.getByLabelText("Subtotal, £400")).toBeOnTheScreen();
    expect(issued.getByLabelText("VAT (20%) · GB123456789, £80")).toBeOnTheScreen();
    expect(issued.getByLabelText("Total with VAT, £480")).toBeOnTheScreen();
    expect(issued.getByText("Mark as paid")).toBeOnTheScreen();
    expect(issued.getByText("Void invoice")).toBeOnTheScreen();
    expect(issued.queryByText("Issue invoice")).toBeNull();

    const paid = within(screen.getByTestId(card(PAID)));
    expect(paid.getByText("INV-0003: Northumbrian Co")).toBeOnTheScreen();
    expect(
      paid.getByText("Issued 10 Oct 2026 · Due 9 Nov 2026 · Tax year 2026/27 · Paid 20 Nov 2026"),
    ).toBeOnTheScreen();
    expect(paid.getByLabelText("Hours (1 item), 12.50 hrs")).toBeOnTheScreen();
    expect(paid.getByLabelText("Subtotal, £1,000")).toBeOnTheScreen();
    expect(paid.getByLabelText("VAT (20%) · GB123456789, £200")).toBeOnTheScreen();
    expect(paid.getByLabelText("Total with VAT, £1,200")).toBeOnTheScreen();
    expect(paid.getByText("Add to Self Assessment")).toBeOnTheScreen();
    expect(
      paid.getByText(
        "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
      ),
    ).toBeOnTheScreen();
    expect(paid.queryByText("Void invoice")).toBeNull();

    const voided = within(screen.getByTestId(card(VOID)));
    expect(voided.getByText("INV-0004: Cancelled Client")).toBeOnTheScreen();
    expect(voided.getByText("Void")).toBeOnTheScreen();
    expect(
      voided.getByLabelText("Hours and entries, Not kept for this void invoice"),
    ).toBeOnTheScreen();
    expect(voided.getByLabelText("Subtotal, £500")).toBeOnTheScreen();
    expect(voided.getByLabelText("Total, £500")).toBeOnTheScreen();
    // Restore to draft beside the status, and Preview invoice, which writes nothing to the account.
    expect(voided.getAllByRole("button")).toHaveLength(2);
    expect(voided.getByLabelText("Restore INV-0004 to draft")).toBeOnTheScreen();

    // Preview invoice replaces the website print link (S23 follow-ups ruling 3).
    for (const id of [DRAFT, ISSUED, PAID, VOID]) {
      expect(within(screen.getByTestId(card(id))).getByText("Preview invoice")).toBeOnTheScreen();
      expect(within(screen.getByTestId(card(id))).queryAllByRole("link")).toHaveLength(0);
    }
  });

  it("an empty list shows the mobile empty line, and a failed invoices read never shows it", async () => {
    await renderInvoicing(fakeApi(routesFor({ invoices: [] })));
    await openInvoices(0);
    expect(screen.getByText(INVOICE_ACTIONS.empty)).toBeOnTheScreen();
    expect(INVOICE_ACTIONS.empty).not.toMatch(/tab/);
    await screen.unmount();

    await renderInvoicing(
      fakeApi(routesFor({ overrides: { "GET /invoices": () => fail("unavailable", 503) } })),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("invoicing-error")).toBeOnTheScreen();
    expect(screen.queryByText(INVOICE_ACTIONS.empty)).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("selects unbilled entries, creates a draft with live engine totals and one Idempotency-Key, then opens Invoices", async () => {
    jest
      .spyOn(Crypto, "randomUUID")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000a01")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000a02");
    let invoices: Array<InvoiceDto> = [...INVOICES];
    let logs: Array<WorkLogEntryDto> = [...WORK_LOGS];
    let attempts = 0;
    const post = jest.fn((body: unknown) => {
      attempts += 1;
      if (attempts === 1) {
        fail("unavailable", 503);
      }
      const parsed = CreateInvoiceRequest.parse(body);
      const created: InvoiceDto = {
        ...DRAFT,
        id: "33333333-3333-4333-8333-333333333305",
        invoiceNumber: "INV-0005",
        clientName: parsed.clientName,
        vatRatePct: parsed.vatRatePct ?? null,
        lineCount: 2,
        totalHours: 15.5,
        subtotal: 1065,
        vatAmount: 213,
        total: 1278,
        updatedAt: "2026-11-21T12:00:00.000Z",
      };
      invoices = [created, ...invoices];
      logs = logs.map((l) =>
        parsed.workLogEntryIds.includes(l.id) ? { ...l, invoiceId: created.id } : l,
      );
      return { invoice: created };
    });
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /work-logs": () => fakePage({ entries: logs, nextCursor: null }, null),
          "GET /invoices": () => fakePage({ invoices, nextCursor: null }, null),
          "POST /invoices": post,
        },
      }),
    );
    await renderInvoicing(api);
    await screen.findByTestId("invoicing-strip");

    await user().press(screen.getByTestId("invoicing-open-draft"));
    expect(await screen.findByTestId("draft-invoice-sheet")).toBeOnTheScreen();
    expect(screen.getByText("Create invoice INV-0005")).toBeOnTheScreen();
    await chooseWorkClient("All clients");
    await user().press(screen.getByRole("checkbox", { name: "Select all shown (2)" }));
    // By hand: 10 + 5.5 = 15.50 hrs.
    expect(screen.getByText("2 selected (15.50 hrs)")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-vat-rate").props.value).toBe("");
    expect(screen.getByText("Payment terms: 30 days")).toBeOnTheScreen();
    // By hand: £625 + £440 = £1,065, no VAT.
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£1,065");

    await user().type(screen.getByTestId("draft-invoice-form-client-name"), "Britannia Media Ltd");
    await user().type(screen.getByTestId("draft-invoice-form-vat-rate"), "20");
    // By hand: £1,065 x 20% = £213; £1,065 + £213 = £1,278.
    expect(screen.getByLabelText("VAT (20%), £213")).toBeOnTheScreen();
    expect(screen.getByLabelText("VAT number, GB123456789")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£1,278");

    // An unknown outcome keeps the sheet and never claims nothing changed.
    await user().press(screen.getByTestId("draft-invoice-form-submit"));
    await settle();
    expect(screen.getByText(DRAFT_INVOICE_FORM.createFailed)).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe(
      "Britannia Media Ltd",
    );

    const settingsReads = api.calls.filter((c) => c.path === "/invoicing/settings").length;
    await user().press(screen.getByTestId("draft-invoice-form-submit"));
    await settle();

    const posts = api.calls.filter((c) => c.method === "POST" && c.path === "/invoices");
    expect(posts.map((c) => c.idempotencyKey)).toEqual([
      "00000000-0000-4000-8000-000000000a01",
      "00000000-0000-4000-8000-000000000a01",
    ]);
    expect(posts[1]?.body).toEqual({
      workLogEntryIds: [ENTRY_UNBILLED_1.id, ENTRY_UNBILLED_2.id],
      clientName: "Britannia Media Ltd",
      clientEmail: null,
      clientAddress: null,
      issueDate: TODAY_ISO,
      vatRatePct: 20,
      notes: null,
    });
    expect(posts[1]?.ifMatch).toBeUndefined();
    // Ruling 12: the Invoices section opens after the save, with the new draft on it.
    expect(screen.queryByTestId("draft-invoice-sheet")).toBeNull();
    expect(screen.getByText("Draft invoice created")).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Invoices (5)" })).toBeChecked();
    expect(screen.getByText("INV-0005: Britannia Media Ltd")).toBeOnTheScreen();
    // Entries and settings are read again (the next number moves on).
    expect(api.calls.filter((c) => c.path === "/invoicing/settings").length).toBeGreaterThan(
      settingsReads,
    );
  });

  it("starts a draft on the newest client's unbilled work when nothing is selected", async () => {
    await renderInvoicing(fakeApi(routesFor({ workLogs: [ENTRY_UNBILLED_1, ENTRY_UNBILLED_2] })));
    await screen.findByTestId("invoicing-strip");
    await user().press(screen.getByTestId("invoicing-open-draft"));
    expect(await screen.findByTestId("draft-invoice-sheet")).toBeOnTheScreen();
    // The newest entry names no client, so it is the newest that does: Britannia's 10 hours, £625.
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe(
      "Britannia Media Ltd",
    );
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£625");
  });

  it("narrows the list, its CSV and the draft it starts by client and dates", async () => {
    const csv = memoryCsvShare();
    const albion = { ...ENTRY_UNBILLED_2, clientName: "Albion Retail", date: "2026-11-02" };
    await renderInvoicing(
      fakeApi(routesFor({ workLogs: [ENTRY_UNBILLED_1, albion, ENTRY_BILLED_3] })),
      { csvShare: csv.deps },
    );
    await screen.findByTestId("invoicing-strip");
    await user().press(screen.getByTestId("work-log-list-filters-client"));
    await user().press(screen.getByRole("radio", { name: "Albion Retail" }));
    for (const [part, text] of [
      ["day", "3"],
      ["month", "11"],
      ["year", "2026"],
    ] as const) {
      await fireEvent.changeText(screen.getByTestId(`work-log-list-filters-to-${part}`), text);
    }
    expect(screen.getByText("Backend contract wiring")).toBeOnTheScreen();
    expect(screen.queryByText("Discovery workshop")).toBeNull();
    expect(screen.queryByText("Frontend accessibility pass")).toBeNull();

    await user().press(screen.getByTestId("invoicing-export-work-log"));
    await settle();
    expect(csv.shared[0]?.text).toContain("Backend contract wiring");
    expect(csv.shared[0]?.text).not.toContain("Discovery workshop");

    await user().press(screen.getByTestId("invoicing-open-draft"));
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe("Albion Retail");
    expect(screen.getByTestId("draft-invoice-form-work-filters-to-day").props.value).toBe("3");
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£440");
  });

  it("starts with nothing ticked when no entry names a client", async () => {
    const noClient = { ...ENTRY_UNBILLED_1, clientName: null };
    await renderInvoicing(fakeApi(routesFor({ workLogs: [noClient, ENTRY_UNBILLED_2] })));
    await screen.findByTestId("invoicing-strip");
    await user().press(screen.getByTestId("invoicing-open-draft"));
    expect(await screen.findByText("0 selected (0.00 hrs)")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe("");
  });

  it("offers no draft when nothing is unbilled", async () => {
    await renderInvoicing(fakeApi(routesFor({ workLogs: [ENTRY_BILLED_3] })));
    await screen.findByTestId("invoicing-strip");
    expect(screen.getByTestId("invoicing-open-draft")).toBeDisabled();
  });

  it("shows no figures strip or filters before any work or invoice is recorded", async () => {
    await renderInvoicing(fakeApi(routesFor({ workLogs: [], invoices: [] })));
    expect(
      await screen.findByText("No work logged yet. Add your first billable entry with Log work."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing-strip")).toBeNull();
    expect(screen.queryByTestId("work-log-list-search")).toBeNull();
  });

  it("Delete draft waits for ConfirmDialog, Mark as paid for its sheet; each sends If-Match only when confirmed", async () => {
    const live = liveInvoices();
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /tax-records": () => [],
          "GET /invoices": live.get,
          [`POST /invoices/${ISSUED.id}/mark-paid`]: (body) =>
            live.set(ISSUED.id, {
              status: "paid",
              paidDate: MarkInvoicePaidRequest.parse(body).paidDate,
              updatedAt: "2026-11-21T12:00:00.000Z",
            }),
          [`DELETE /invoices/${DRAFT.id}`]: () => live.remove(DRAFT.id),
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");
    await renderInvoicing(api);
    await openInvoices();
    const writes = () => api.calls.filter((c) => c.method !== "GET");

    // Mark as paid: a sheet (S23 follow-ups ruling 2), not an alert. It names the invoice, starts
    // on today's London date and Cancel sends nothing.
    await user().press(screen.getByTestId(`${card(ISSUED)}-mark-paid`));
    await settle();
    expect(alertSpy).not.toHaveBeenCalled();
    const sheet = within(screen.getByTestId("mark-paid-sheet"));
    expect(sheet.getByText("Mark INV-0002 as paid?")).toBeOnTheScreen();
    expect(
      sheet.getByText("You can change the paid date later, or mark the invoice as not paid."),
    ).toBeOnTheScreen();
    expect(sheet.getByTestId("mark-paid-form-tax-year")).toHaveTextContent(
      "It will count as paid in the 2026/27 tax year.",
    );
    await user().press(sheet.getByTestId("mark-paid-form-cancel"));
    await settle();
    expect(screen.queryByTestId("mark-paid-sheet")).toBeNull();
    expect(writes()).toEqual([]);

    // A date before the issue date (6 Nov 2026) shows the field line and sends nothing.
    await user().press(screen.getByTestId(`${card(ISSUED)}-mark-paid`));
    await settle();
    await user().clear(screen.getByTestId("mark-paid-form-date-day"));
    await user().type(screen.getByTestId("mark-paid-form-date-day"), "5");
    await user().clear(screen.getByTestId("mark-paid-form-date-month"));
    await user().type(screen.getByTestId("mark-paid-form-date-month"), "11");
    await user().press(screen.getByTestId("mark-paid-form-submit"));
    await settle();
    expect(
      screen.getByText("The paid date cannot be before the issue date, 6 Nov 2026."),
    ).toBeOnTheScreen();
    expect(writes()).toEqual([]);

    // The issue date itself is sent as typed.
    await user().clear(screen.getByTestId("mark-paid-form-date-day"));
    await user().type(screen.getByTestId("mark-paid-form-date-day"), "6");
    await user().press(screen.getByTestId("mark-paid-form-submit"));
    await settle();
    expect(screen.queryByTestId("mark-paid-sheet")).toBeNull();
    expect(writes()).toEqual([
      {
        method: "POST",
        path: `/invoices/${ISSUED.id}/mark-paid`,
        body: { paidDate: "2026-11-06", addToSelfAssessment: true },
        ifMatch: `"${ISSUED.updatedAt}"`,
      },
    ]);
    expect(screen.getByText("Invoice marked as paid")).toBeOnTheScreen();

    // Delete draft: Cancel sends nothing; confirm sends DELETE with If-Match.
    answerAlert(alertSpy, 0);
    await user().press(screen.getByTestId(`${card(DRAFT)}-delete`));
    await settle();
    expect(alertSpy).toHaveBeenLastCalledWith(
      "Delete INV-0001?",
      INVOICE_ACTIONS.deleteConfirmMessage,
      expect.anything(),
      expect.anything(),
    );
    expect(writes()).toHaveLength(1);
    answerAlert(alertSpy, 1);
    await user().press(screen.getByTestId(`${card(DRAFT)}-delete`));
    await settle();
    expect(writes().at(-1)).toMatchObject({
      method: "DELETE",
      path: `/invoices/${DRAFT.id}`,
      ifMatch: `"${DRAFT.updatedAt}"`,
    });
    expect(screen.getByText("Draft invoice deleted")).toBeOnTheScreen();
    expect(screen.queryByTestId(card(DRAFT))).toBeNull();
  });

  it("void waits for ConfirmDialog, then sends If-Match and reads entries, invoices and settings again", async () => {
    const live = liveInvoices();
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": live.get,
          [`POST /invoices/${ISSUED.id}/void`]: () =>
            live.set(ISSUED.id, { status: "void", updatedAt: "2026-11-21T12:00:00.000Z" }),
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");
    await renderInvoicing(api);
    await openInvoices();
    const reads = (path: string) => api.calls.filter((c) => c.path === path).length;
    const before = { logs: reads("/work-logs"), settings: reads("/invoicing/settings") };

    // A draft is deleted, never voided.
    expect(screen.queryByTestId(`${card(DRAFT)}-void`)).toBeNull();
    answerAlert(alertSpy, 0);
    await user().press(screen.getByTestId(`${card(ISSUED)}-void`));
    await settle();
    expect(alertSpy).toHaveBeenLastCalledWith(
      "Void INV-0002?",
      INVOICE_ACTIONS.voidConfirmMessage,
      expect.anything(),
      expect.anything(),
    );
    expect(api.calls.filter((c) => c.method === "POST")).toEqual([]);

    answerAlert(alertSpy, 1);
    await user().press(screen.getByTestId(`${card(ISSUED)}-void`));
    await settle();
    expect(api.calls.filter((c) => c.method === "POST").at(-1)).toMatchObject({
      path: `/invoices/${ISSUED.id}/void`,
      body: {},
      ifMatch: `"${ISSUED.updatedAt}"`,
    });
    expect(screen.getByText("Invoice voided")).toBeOnTheScreen();
    expect(reads("/work-logs")).toBeGreaterThan(before.logs);
    expect(reads("/invoicing/settings")).toBeGreaterThan(before.settings);
  });

  it("restore to draft sends at once with If-Match, and a refusal with a known reason shows that reason", async () => {
    let refuse = true;
    const live = liveInvoices();
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": live.get,
          [`POST /invoices/${VOID.id}/restore-draft`]: () => {
            if (refuse) {
              refuse = false;
              return fail(
                "client",
                409,
                "conflict",
                INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice,
              );
            }
            return live.set(VOID.id, { status: "draft", updatedAt: "2026-11-21T12:00:00.000Z" });
          },
        },
      }),
    );
    await renderInvoicing(api);
    await openInvoices();

    await user().press(screen.getByLabelText(`Restore ${VOID.invoiceNumber} to draft`));
    await settle();
    expect(screen.getByText(INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice)).toBeOnTheScreen();

    await user().press(screen.getByLabelText(`Restore ${VOID.invoiceNumber} to draft`));
    await settle();
    expect(api.calls.filter((c) => c.method === "POST").at(-1)).toMatchObject({
      path: `/invoices/${VOID.id}/restore-draft`,
      body: {},
      ifMatch: `"${VOID.updatedAt}"`,
    });
    expect(screen.getByText("Invoice restored to draft")).toBeOnTheScreen();
  });

  it("Issue invoice sends at once with If-Match, and a 409 shows the plain refusal line and reads again", async () => {
    let refuse = true;
    const live = liveInvoices();
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": live.get,
          [`POST /invoices/${DRAFT.id}/issue`]: () => {
            if (refuse) {
              refuse = false;
              return fail("client", 409, "conflict");
            }
            return live.set(DRAFT.id, { status: "issued", updatedAt: "2026-11-21T12:00:00.000Z" });
          },
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");
    await renderInvoicing(api);
    await openInvoices();
    const invoiceReads = api.calls.filter((c) => c.path === "/invoices").length;

    await user().press(screen.getByTestId(`${card(DRAFT)}-issue`));
    await settle();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(WORK_LOG_FORM.refused);
    expect(screen.queryByText(/conflict/)).toBeNull();
    expect(api.calls.filter((c) => c.path === "/invoices").length).toBeGreaterThan(invoiceReads);

    await user().press(screen.getByTestId(`${card(DRAFT)}-issue`));
    await settle();
    const issues = api.calls.filter((c) => c.path === `/invoices/${DRAFT.id}/issue`);
    expect(issues.map((c) => c.ifMatch)).toEqual([`"${DRAFT.updatedAt}"`, `"${DRAFT.updatedAt}"`]);
    expect(screen.getByText("Invoice issued")).toBeOnTheScreen();
    expect(within(screen.getByTestId(card(DRAFT))).getByText("Mark as paid")).toBeOnTheScreen();
  });

  it("Add to Self Assessment sends nothing until tapped, then syncs with If-Match and reads tax records again", async () => {
    const live = liveInvoices();
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": live.get,
          [`POST /invoices/${PAID.id}/sync-to-tax`]: () =>
            live.set(PAID.id, {
              taxRecordId: "44444444-4444-4444-8444-444444444401",
              updatedAt: "2026-11-21T12:00:00.000Z",
            }),
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");
    const { onOpenSelfAssessment } = await renderInvoicing(api);
    await openInvoices();
    await settle();
    expect(api.calls.filter((c) => c.path.endsWith("/sync-to-tax"))).toEqual([]);
    const taxReads = api.calls.filter((c) => c.path === "/tax-records").length;

    await user().press(screen.getByTestId(`${card(PAID)}-sync`));
    await settle();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(api.calls.filter((c) => c.path.endsWith("/sync-to-tax"))).toEqual([
      expect.objectContaining({ method: "POST", body: {}, ifMatch: `"${PAID.updatedAt}"` }),
    ]);
    expect(api.calls.filter((c) => c.path === "/tax-records").length).toBeGreaterThan(taxReads);

    const paid = within(screen.getByTestId(card(PAID)));
    expect(paid.getByText("Added to Self Assessment")).toBeOnTheScreen();
    expect(paid.queryByText("Add to Self Assessment")).toBeNull();
    await user().press(paid.getByText("View in Self Assessment"));
    expect(onOpenSelfAssessment).toHaveBeenCalledTimes(1);
  });

  it("Mark as paid starts switched off when that tax year already has other income", async () => {
    const api = fakeApi(
      routesFor({
        overrides: { [`POST /invoices/${ISSUED.id}/mark-paid`]: () => ({ invoice: ISSUED }) },
      }),
    );
    await renderInvoicing(api);
    await openInvoices();
    await settle();
    expect(screen.getByTestId(`${card(PAID)}-sync-warning`)).toHaveTextContent(
      /already has other self-employed income in 2026\/27/,
    );
    await user().press(screen.getByTestId(`${card(ISSUED)}-mark-paid`));
    await settle();
    expect(screen.getByRole("switch")).not.toBeChecked();
    await user().press(screen.getByTestId("mark-paid-form-submit"));
    await settle();
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([
      expect.objectContaining({ body: { paidDate: TODAY_ISO, addToSelfAssessment: false } }),
    ]);
  });

  it("changes a paid date in its sheet, and marks as not paid once confirmed, each with If-Match", async () => {
    const recordId = "44444444-4444-4444-8444-444444444401";
    const linked = { ...PAID, taxRecordId: recordId };
    const live = liveInvoices(INVOICES.map((row) => (row.id === PAID.id ? linked : row)));
    const later = "2026-11-21T12:00:00.000Z";
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /tax-records": () => [
            taxRecord({ id: recordId, amount: 1000, frequency: "one-off", date: "2026-11-20" }),
          ],
          "GET /invoices": live.get,
          [`POST /invoices/${PAID.id}/change-paid-date`]: () =>
            live.set(PAID.id, { paidDate: "2026-11-19", updatedAt: later }),
          [`POST /invoices/${PAID.id}/mark-unpaid`]: () =>
            fail("client", 409, "conflict", INVOICE_REFUSALS.recordHasReceipt),
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");
    await renderInvoicing(api);
    await openInvoices();
    const writes = () => api.calls.filter((c) => c.method !== "GET");

    await user().press(screen.getByTestId(`${card(PAID)}-change-paid-date`));
    await settle();
    expect(screen.getByText("Change the paid date of INV-0003")).toBeOnTheScreen();
    await user().clear(screen.getByTestId("mark-paid-form-date-day"));
    await user().type(screen.getByTestId("mark-paid-form-date-day"), "19");
    await user().press(screen.getByTestId("mark-paid-form-submit"));
    await settle();
    expect(writes()).toEqual([
      {
        method: "POST",
        path: `/invoices/${PAID.id}/change-paid-date`,
        body: { paidDate: "2026-11-19" },
        ifMatch: `"${PAID.updatedAt}"`,
      },
    ]);
    expect(screen.getByText("Paid date changed")).toBeOnTheScreen();

    answerAlert(alertSpy, 1);
    await user().press(screen.getByTestId(`${card(PAID)}-mark-unpaid`));
    await settle();
    expect(alertSpy).toHaveBeenLastCalledWith(
      "Mark INV-0003 as not paid?",
      "It goes back to issued, and its paid date is removed. The £1,000 it added to Self Assessment, dated 20 Nov 2026, is removed too.",
      expect.anything(),
      expect.anything(),
    );
    expect(writes()[1]).toMatchObject({
      path: `/invoices/${PAID.id}/mark-unpaid`,
      ifMatch: `"${later}"`,
    });
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(
      INVOICE_REFUSALS.recordHasReceipt,
    );
  });

  it("deleting the Self Assessment record made from an invoice brings back Add to Self Assessment", async () => {
    const recordId = "44444444-4444-4444-8444-444444444401";
    const live = liveInvoices(
      INVOICES.map((row) => (row.id === PAID.id ? { ...row, taxRecordId: recordId } : row)),
    );
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": live.get,
          [`DELETE /tax-records/${recordId}`]: () => {
            // The server clears the invoice's link when its record goes.
            live.set(PAID.id, { taxRecordId: null, updatedAt: "2026-11-21T12:00:00.000Z" });
            return { success: true };
          },
        },
      }),
    );
    let taxWrites: TaxRecordWrites | null = null;
    await renderInvoicing(api, {
      extra: <TaxRecordWritesProbe onWrites={(writes) => (taxWrites = writes)} />,
    });
    await openInvoices();
    const paid = () => within(screen.getByTestId(card(PAID)));
    expect(paid().getByText("Added to Self Assessment")).toBeOnTheScreen();
    expect(paid().queryByText("Add to Self Assessment")).toBeNull();
    const invoiceReads = api.calls.filter((c) => c.path === "/invoices").length;

    const writes = taxWrites as TaxRecordWrites | null;
    if (!writes) {
      throw new Error("no tax record writes");
    }
    let result: string | undefined;
    await act(async () => {
      result = await writes.remove(recordId);
    });
    await settle();
    expect(result).toBe("saved");

    expect(api.calls.filter((c) => c.path === "/invoices").length).toBeGreaterThan(invoiceReads);
    expect(paid().getByText("Add to Self Assessment")).toBeOnTheScreen();
    expect(paid().getByTestId(`${card(PAID)}-sync-helper`)).toHaveTextContent(
      "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
    );
    expect(paid().queryByText("Added to Self Assessment")).toBeNull();
  });

  it("a 404 on Issue (invoice gone) shows the plain refusal line and reads the lists again", async () => {
    const api = fakeApi(
      routesFor({
        overrides: { [`POST /invoices/${DRAFT.id}/issue`]: () => fail("not-found", 404) },
      }),
    );
    await renderInvoicing(api);
    await openInvoices();
    const reads = (path: string) => api.calls.filter((c) => c.path === path).length;
    const before = { invoices: reads("/invoices"), logs: reads("/work-logs") };

    await user().press(screen.getByTestId(`${card(DRAFT)}-issue`));
    await settle();
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(WORK_LOG_FORM.refused);
    expect(reads("/invoices")).toBeGreaterThan(before.invoices);
    expect(reads("/work-logs")).toBeGreaterThan(before.logs);
  });

  it("a timed-out Issue says the outcome is unknown and reads the lists again", async () => {
    const api = fakeApi(
      routesFor({
        overrides: { [`POST /invoices/${DRAFT.id}/issue`]: () => fail("unavailable") },
      }),
    );
    await renderInvoicing(api);
    await openInvoices();
    const reads = (path: string) => api.calls.filter((c) => c.path === path).length;
    const before = { invoices: reads("/invoices"), logs: reads("/work-logs") };

    await user().press(screen.getByTestId(`${card(DRAFT)}-issue`));
    await settle();
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(
      INVOICE_ACTIONS.issueFailed,
    );
    expect(reads("/invoices")).toBeGreaterThan(before.invoices);
    expect(reads("/work-logs")).toBeGreaterThan(before.logs);
  });

  it("a confirm dialog sends If-Match from the invoice it was opened with, even after a fresh read", async () => {
    const live = liveInvoices();
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": live.get,
          [`POST /invoices/${ISSUED.id}/void`]: () => fail("client", 412),
        },
      }),
    );
    const alertSpy = jest.spyOn(Alert, "alert");
    const { queryClient } = await renderInvoicing(api);
    await openInvoices();

    const held = holdAlert(alertSpy);
    await user().press(screen.getByTestId(`${card(ISSUED)}-void`));
    await settle();

    // The invoice changes elsewhere and the list is read again while the dialog is open.
    live.set(ISSUED.id, { notes: "Changed elsewhere", updatedAt: "2026-11-21T11:00:00.000Z" });
    await act(async () => {
      await queryClient.invalidateQueries();
    });
    await settle();

    await act(async () => {
      held.buttons?.[1]?.onPress?.();
    });
    await settle();
    expect(api.calls.filter((c) => c.path === `/invoices/${ISSUED.id}/void`)).toEqual([
      expect.objectContaining({ method: "POST", ifMatch: `"${ISSUED.updatedAt}"` }),
    ]);
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(WORK_LOG_FORM.conflict);
  });

  it("confirming the Mark as paid sheet after the connection drops sends nothing and says changes need a connection", async () => {
    const api = fakeApi(routesFor());
    const { setOffline } = await renderInvoicing(api);
    await openInvoices();

    await user().press(screen.getByTestId(`${card(ISSUED)}-mark-paid`));
    await settle();

    await setOffline(true);
    await settle();
    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();

    await user().press(screen.getByTestId("mark-paid-form-submit"));
    await settle();
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(SAVED_FIGURES.changes);
    expect(screen.queryByTestId(`${card(ISSUED)}-mark-paid`)).toBeNull();

    // Back online, the line goes and the action returns.
    await setOffline(false);
    await settle();
    expect(screen.queryByTestId("invoicing-action-error")).toBeNull();
    expect(screen.getByTestId(`${card(ISSUED)}-mark-paid`)).toBeOnTheScreen();
  });

  it("Edit draft: a 412 keeps typed values, shows CONFLICT_MESSAGE, and the retry sends the fresh If-Match", async () => {
    let current: InvoiceDto = { ...DRAFT };
    let patches = 0;
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoices": () =>
            fakePage({ invoices: [current, ISSUED, PAID, VOID], nextCursor: null }, null),
          [`PATCH /invoices/${DRAFT.id}`]: (body) => {
            patches += 1;
            if (patches === 1) {
              current = {
                ...current,
                notes: "Changed elsewhere",
                updatedAt: "2026-11-21T11:00:00.000Z",
              };
              return fail("client", 412);
            }
            const parsed = UpdateInvoiceRequest.parse(body);
            current = {
              ...current,
              clientName: parsed.clientName ?? current.clientName,
              vatRatePct: parsed.vatRatePct ?? null,
              updatedAt: "2026-11-21T12:00:00.000Z",
            };
            return { invoice: current };
          },
        },
      }),
    );
    await renderInvoicing(api);
    await openInvoices();

    await user().press(screen.getByTestId(`${card(DRAFT)}-edit`));
    expect(await screen.findByTestId("invoice-edit-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("invoice-edit-form-vat-rate").props.value).toBe("");
    await user().clear(screen.getByTestId("invoice-edit-form-client-name"));
    await user().type(screen.getByTestId("invoice-edit-form-client-name"), "Renamed Client");
    await user().type(screen.getByTestId("invoice-edit-form-vat-rate"), "20");
    await user().press(screen.getByTestId("invoice-edit-form-submit"));
    await settle();

    expect(screen.getByText(WORK_LOG_FORM.conflict)).toBeOnTheScreen();
    expect(screen.getByTestId("invoice-edit-form-client-name").props.value).toBe("Renamed Client");
    expect(screen.getByTestId("invoice-edit-form-vat-rate").props.value).toBe("20");

    await user().press(screen.getByTestId("invoice-edit-form-submit"));
    await settle();
    const sent = api.calls.filter((c) => c.method === "PATCH");
    expect(sent.map((c) => c.ifMatch)).toEqual([
      `"${DRAFT.updatedAt}"`,
      '"2026-11-21T11:00:00.000Z"',
    ]);
    // What was typed is sent as typed: the notes field was empty when the conflict came.
    expect(sent[1]?.body).toEqual({ clientName: "Renamed Client", vatRatePct: 20, notes: null });
    expect(screen.queryByTestId("invoice-edit-sheet")).toBeNull();
    expect(screen.getByText("INV-0001: Renamed Client")).toBeOnTheScreen();
  });

  it("offline hides every invoice write while an open sheet keeps its values", async () => {
    const api = fakeApi(routesFor());
    const { setOffline } = await renderInvoicing(api);
    await openInvoices();
    await user().press(screen.getByTestId(`${card(DRAFT)}-edit`));
    await user().type(screen.getByTestId("invoice-edit-form-notes"), "Kept offline");

    await setOffline(true);
    await settle();

    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
    expect(screen.getByTestId("invoice-edit-form-notes").props.value).toBe("Kept offline");
    expect(screen.getByTestId("invoice-edit-form-offline")).toHaveTextContent(
      SAVE_NEEDS_CONNECTION,
    );
    for (const suffix of ["edit", "issue", "void", "delete"]) {
      expect(screen.queryByTestId(`${card(DRAFT)}-${suffix}`)).toBeNull();
    }
    expect(screen.queryByTestId(`${card(ISSUED)}-mark-paid`)).toBeNull();
    expect(screen.queryByTestId(`${card(PAID)}-sync`)).toBeNull();
    await user().press(screen.getByTestId("invoice-edit-form-submit"));
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
  });
});

const SETTINGS_ETAG = `"${SETTINGS.updatedAt}"`;
const settingsField = (id: string) => screen.getByTestId(`invoicing-settings-form-${id}`);

const openSettings = async () => {
  await screen.findByTestId("invoicing-strip");
  await user().press(screen.getByRole("radio", { name: "Invoicing settings" }));
};

describe("Invoicing screen: settings and CSV exports (S23 PR D)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("saves the settings with If-Match and the strict body, then shows the saved next number", async () => {
    let current: InvoicingSettingsDto = { ...SETTINGS };
    const patch = jest.fn((body: unknown) => {
      const parsed = UpdateInvoicingSettingsRequest.parse(body);
      current = {
        ...current,
        ...parsed,
        defaultHourlyRate: parsed.defaultHourlyRate ?? null,
        businessName: parsed.businessName ?? null,
        businessAddress: parsed.businessAddress ?? null,
        businessEmail: parsed.businessEmail ?? null,
        vatNumber: parsed.vatNumber ?? null,
        updatedAt: "2026-11-21T12:00:00.000Z",
      };
      return { settings: current };
    });
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoicing/settings": () => ({ settings: current }),
          "PATCH /invoicing/settings": patch,
        },
      }),
    );
    await renderInvoicing(api);
    await openSettings();

    expect(screen.getByText("Next invoice will be formatted as INV-0005.")).toBeOnTheScreen();
    expect(settingsField("default-rate").props.value).toBe("80");

    await user().clear(settingsField("next-sequence"));
    await user().type(settingsField("next-sequence"), "12");
    await user().clear(settingsField("invoice-prefix"));
    await user().type(settingsField("invoice-prefix"), "SN-");
    await user().clear(settingsField("vat-number"));
    await user().press(settingsField("submit"));
    await settle();

    const patches = api.calls.filter((c) => c.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(patches[0]?.path).toBe("/invoicing/settings");
    expect(patches[0]?.ifMatch).toBe(SETTINGS_ETAG);
    expect(patches[0]?.body).toEqual({
      defaultHourlyRate: 80,
      businessName: "Studio North Ltd",
      businessAddress: "14 King Street, Manchester",
      businessEmail: "billing@studionorth.example",
      vatNumber: null,
      invoicePrefix: "SN-",
      nextInvoiceSequence: 12,
      defaultPaymentTermsDays: 30,
    });
    expect(UpdateInvoicingSettingsRequest.safeParse(patches[0]?.body).success).toBe(true);
    expect(screen.getByText(INVOICING_SETTINGS_FORM.savedToast)).toBeOnTheScreen();
    // Read again: the line and the fields show the saved settings.
    expect(screen.getByText("Next invoice will be formatted as SN-0012.")).toBeOnTheScreen();
    expect(settingsField("vat-number").props.value).toBe("");
    expect(api.calls.filter((c) => c.path === "/invoicing/settings")).toHaveLength(3);
  });

  it("an unreadable value shows its field line, read with its name, and sends nothing", async () => {
    const api = fakeApi(routesFor());
    await renderInvoicing(api);
    await openSettings();
    await user().clear(settingsField("payment-terms"));
    await user().type(settingsField("payment-terms"), "400");
    await user().clear(settingsField("business-email"));
    await user().type(settingsField("business-email"), "billing at studio");
    await user().press(settingsField("submit"));
    await settle();

    expect(
      screen.getByLabelText(
        `Default payment terms (days). ${INVOICING_FIELD_MESSAGES.defaultPaymentTermsDays}`,
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Business email. ${INVOICING_FIELD_MESSAGES.businessEmail}`),
    ).toBeOnTheScreen();
    expect(settingsField("payment-terms").props.value).toBe("400");
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
  });

  it("412 keeps the typed values, shows CONFLICT_MESSAGE, reads again and sends the fresh If-Match", async () => {
    let current: InvoicingSettingsDto = { ...SETTINGS };
    let patchCount = 0;
    const patch = jest.fn((body: unknown) => {
      patchCount += 1;
      if (patchCount === 1) {
        current = {
          ...current,
          nextInvoiceSequence: 7,
          updatedAt: "2026-11-21T11:00:00.000Z",
        };
        fail("client", 412);
      }
      current = {
        ...current,
        ...UpdateInvoicingSettingsRequest.parse(body),
        updatedAt: "2026-11-21T12:00:00.000Z",
      };
      return { settings: current };
    });
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /invoicing/settings": () => ({ settings: current }),
          "PATCH /invoicing/settings": patch,
        },
      }),
    );
    await renderInvoicing(api);
    await openSettings();

    await user().clear(settingsField("business-name"));
    await user().type(settingsField("business-name"), "My typed name");
    await user().press(settingsField("submit"));
    await settle();

    expect(screen.getByText(WORK_LOG_FORM.conflict)).toBeOnTheScreen();
    expect(settingsField("business-name").props.value).toBe("My typed name");
    // The saved number moved on elsewhere: the line follows the settings read again.
    expect(screen.getByText("Next invoice will be formatted as INV-0007.")).toBeOnTheScreen();

    await user().press(settingsField("submit"));
    await settle();
    const patches = api.calls.filter((c) => c.method === "PATCH");
    expect(patches.map((c) => c.ifMatch)).toEqual([SETTINGS_ETAG, '"2026-11-21T11:00:00.000Z"']);
    expect(screen.queryByText(WORK_LOG_FORM.conflict)).toBeNull();
    expect(screen.getByText(INVOICING_SETTINGS_FORM.savedToast)).toBeOnTheScreen();
  });

  it.each([
    [409, "client"],
    [400, "client"],
    [404, "not-found"],
  ] as const)(
    "a %s shows the plain refusal line and reads the settings again",
    async (status, kind) => {
      const api = fakeApi(
        routesFor({ overrides: { "PATCH /invoicing/settings": () => fail(kind, status) } }),
      );
      await renderInvoicing(api);
      await openSettings();
      await user().press(settingsField("submit"));
      await settle();
      expect(screen.getByText(WORK_LOG_FORM.refused)).toBeOnTheScreen();
      expect(api.calls.filter((c) => c.path === "/invoicing/settings")).toHaveLength(3);
    },
  );

  it("an unknown outcome never claims nothing changed, and keeps what was typed", async () => {
    const api = fakeApi(
      routesFor({ overrides: { "PATCH /invoicing/settings": () => fail("unavailable") } }),
    );
    await renderInvoicing(api);
    await openSettings();
    await user().clear(settingsField("business-name"));
    await user().type(settingsField("business-name"), "Typed before the timeout");
    await user().press(settingsField("submit"));
    await settle();
    expect(screen.getByText(INVOICING_SETTINGS_FORM.saveFailed)).toBeOnTheScreen();
    expect(settingsField("business-name").props.value).toBe("Typed before the timeout");
  });

  it("settings with no readable version are never sent without If-Match", async () => {
    const api = fakeApi(
      routesFor({
        settings: { ...SETTINGS, updatedAt: null },
      }),
    );
    await renderInvoicing(api);
    await openSettings();
    await user().press(settingsField("submit"));
    await settle();
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(screen.getByText(WORK_LOG_FORM.refused)).toBeOnTheScreen();
  });

  it("a row missing its id and version is not 'never saved': it is held back, never sent without If-Match", async () => {
    const { id: _id, updatedAt: _updatedAt, ...withoutVersion } = SETTINGS;
    const api = fakeApi(
      routesFor({
        overrides: { "GET /invoicing/settings": () => ({ settings: withoutVersion }) },
      }),
    );
    await renderInvoicing(api);
    await openSettings();
    await user().press(settingsField("submit"));
    await settle();
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(screen.getByText(WORK_LOG_FORM.refused)).toBeOnTheScreen();
  });

  it("settings never saved go without If-Match, since the server has no version yet", async () => {
    const api = fakeApi(
      routesFor({
        settings: {
          ...SETTINGS,
          id: null,
          defaultHourlyRate: null,
          createdAt: null,
          updatedAt: null,
        },
        overrides: { "PATCH /invoicing/settings": () => ({ settings: SETTINGS }) },
      }),
    );
    await renderInvoicing(api);
    await openSettings();
    expect(settingsField("default-rate").props.value).toBe("");
    await user().press(settingsField("submit"));
    await settle();
    const patches = api.calls.filter((c) => c.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(patches[0]?.ifMatch).toBeUndefined();
    expect(patches[0]?.body).toMatchObject({ defaultHourlyRate: null });
  });

  it("offline hides the save and keeps the page and what was typed", async () => {
    const api = fakeApi(routesFor());
    const { setOffline } = await renderInvoicing(api);
    await openSettings();
    await user().clear(settingsField("business-name"));
    await user().type(settingsField("business-name"), "Kept offline");

    await setOffline(true);
    await settle();

    expect(screen.queryByText(OFFLINE_HEADING)).toBeNull();
    expect(settingsField("business-name").props.value).toBe("Kept offline");
    expect(screen.getByTestId("invoicing-settings-form-offline")).toHaveTextContent(
      SAVE_NEEDS_CONNECTION,
    );
    expect(screen.queryByTestId("invoicing-settings-form-submit")).toBeNull();
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);

    // Back online, the save returns with the typed value still there.
    await setOffline(false);
    await settle();
    expect(settingsField("submit")).toBeOnTheScreen();
    expect(settingsField("business-name").props.value).toBe("Kept offline");
  });

  it("with nothing typed, going offline shows Offline as the other pages do", async () => {
    const { setOffline } = await renderInvoicing(fakeApi(routesFor()));
    await openSettings();
    await setOffline(true);
    await settle();
    expect(screen.getByText(OFFLINE_HEADING)).toBeOnTheScreen();
  });

  it("the work log CSV holds the list as filtered, goes to the share sheet and is deleted after", async () => {
    const csv = memoryCsvShare();
    await renderInvoicing(fakeApi(routesFor()), { csvShare: csv.deps });
    await screen.findByTestId("invoicing-strip");

    await fireEvent.changeText(screen.getByTestId("work-log-list-search"), "Discovery");
    await user().press(screen.getByTestId("invoicing-export-work-log"));
    await settle();

    // By hand: the search leaves one row, the billed Discovery workshop on INV-0002.
    const expected = buildWorkLogsCsvExport(
      [ENTRY_BILLED_3],
      new Map([[ENTRY_BILLED_3.invoiceId ?? "", "INV-0002"]]),
      TODAY_ISO,
    );
    expect(expected.content).toContain("INV-0002");
    expect(expected.content).not.toContain("Frontend accessibility pass");
    expect(csv.shared).toEqual([
      {
        uri: "file:///data/app/cache/exports/work-log-2026-11-21.csv",
        text: `\uFEFF${expected.content}`,
        options: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
      },
    ]);
    // Deleted as soon as the sheet closed.
    expect(csv.files.size).toBe(0);
    expect(screen.queryByTestId("invoicing-action-error")).toBeNull();
  });

  it("the invoices CSV holds every invoice, and a search with no rows disables the work log export", async () => {
    const csv = memoryCsvShare();
    await renderInvoicing(fakeApi(routesFor()), { csvShare: csv.deps });
    await screen.findByTestId("invoicing-strip");

    await fireEvent.changeText(screen.getByTestId("work-log-list-search"), "no such entry");
    expect(screen.getByTestId("invoicing-export-work-log")).toBeDisabled();

    await user().press(screen.getByRole("radio", { name: "Invoices (4)" }));
    await user().press(screen.getByTestId("invoicing-export-invoices"));
    await settle();
    expect(csv.shared.map((f) => f.text)).toEqual([
      `\uFEFF${buildInvoicesCsvExport(INVOICES, TODAY_ISO).content}`,
    ]);
    expect(csv.shared[0]?.uri).toBe("file:///data/app/cache/exports/invoices-2026-11-21.csv");
    expect(csv.files.size).toBe(0);
  });

  it("Share as PDF makes the invoice's PDF, shares it under the engine's name and deletes it", async () => {
    const pdf = memoryPdfShare();
    await renderInvoicing(fakeApi(routesFor()), { pdfShare: pdf.deps });
    await openInvoices();
    await sharePdf("INV-0002");
    await settle();
    expect(pdf.shared).toHaveLength(1);
    expect(pdf.shared[0]?.uri).toBe("file:///data/app/cache/exports/invoice-INV-0002.pdf");
    expect(pdf.shared[0]?.options).toEqual({ mimeType: "application/pdf", UTI: "com.adobe.pdf" });
    expect(pdf.shared[0]?.html).toContain("Invoice INV-0002");
    expect(pdf.shared[0]?.html).toContain("Albion Retail");
    expect(pdf.shared[0]?.html).toContain("VAT number GB123456789");
    expect(pdf.files.size).toBe(0);
    expect(screen.queryByTestId("invoice-preview-share-pdf-error")).toBeNull();
  });

  it("Show extra detail puts each entry's extra detail in the PDF, and only when on", async () => {
    const withNotes = INVOICES.map((invoice) =>
      invoice.id === ISSUED.id
        ? {
            ...invoice,
            entries: invoice.entries.map((entry) => ({ ...entry, notes: "Agenda sent first." })),
          }
        : invoice,
    );
    const pdf = memoryPdfShare();
    await renderInvoicing(fakeApi(routesFor({ invoices: withNotes })), { pdfShare: pdf.deps });
    await openInvoices();
    await sharePdf("INV-0002");
    await settle();
    expect(pdf.shared[0]?.html).not.toContain("Agenda sent first.");
    await user().press(screen.getByRole("checkbox", { name: "Show extra detail" }));
    await user().press(screen.getByTestId("invoice-preview-share-pdf"));
    await settle();
    expect(pdf.shared[1]?.html).toContain('<div class="detail">Agenda sent first.</div>');
    await user().press(screen.getByTestId("invoice-preview-close"));
    await user().press(screen.getByLabelText("Preview invoice INV-0002"));
    expect(screen.getByRole("checkbox", { name: "Show extra detail" })).not.toBeChecked();
  });

  it("a PDF that could not be made says so in its preview only, and leaves no file", async () => {
    const pdf = memoryPdfShare({ printFails: true });
    await renderInvoicing(fakeApi(routesFor()), { pdfShare: pdf.deps });
    await openInvoices();
    await sharePdf("INV-0002");
    await settle();
    expect(screen.getByTestId("invoice-preview-share-pdf-error")).toHaveTextContent(
      "We could not prepare that PDF. Try again.",
    );
    await user().press(screen.getByTestId("invoice-preview-close"));
    await user().press(screen.getByLabelText("Preview invoice INV-0001"));
    expect(screen.queryByTestId("invoice-preview-share-pdf-error")).toBeNull();
    expect(pdf.shared).toEqual([]);
    expect(pdf.files.size).toBe(0);
  });

  it("a PDF that fails after its preview is closed says nothing on another invoice", async () => {
    const pdf = memoryPdfShare();
    let failPrint: (() => void) | undefined;
    jest.mocked(pdf.deps.print.printToFile).mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          failPrint = () => reject(new Error("no printer"));
        }),
    );
    await renderInvoicing(fakeApi(routesFor()), { pdfShare: pdf.deps });
    await openInvoices();
    await sharePdf("INV-0002");
    await user().press(screen.getByTestId("invoice-preview-close"));
    await user().press(screen.getByLabelText("Preview invoice INV-0001"));
    expect(shareButton()).toBeBusy();
    await act(async () => failPrint?.());
    await settle();
    expect(shareButton()).not.toBeBusy();
    expect(screen.queryByTestId("invoice-preview-share-pdf-error")).toBeNull();
  });

  it("two Share as PDF taps in one render make one PDF, and the preview settles", async () => {
    const pdf = memoryPdfShare();
    let closeSheet: (() => void) | undefined;
    jest.mocked(pdf.deps.share.share).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          closeSheet = resolve;
        }),
    );
    await renderInvoicing(fakeApi(routesFor()), { pdfShare: pdf.deps });
    await openInvoices();
    await user().press(screen.getByLabelText("Preview invoice INV-0002"));
    // Both presses land before React renders again, so both read the same state.
    await act(async () => {
      void fireEvent.press(shareButton());
      void fireEvent.press(shareButton());
    });
    await settle();
    expect(pdf.deps.print.printToFile).toHaveBeenCalledTimes(1);
    expect(shareButton()).toBeBusy();

    // The sheet closes: the button is idle again, and the next tap works.
    await act(async () => closeSheet?.());
    await settle();
    expect(shareButton()).not.toBeBusy();
    await user().press(shareButton());
    await settle();
    expect(pdf.deps.print.printToFile).toHaveBeenCalledTimes(2);
    expect(shareButton()).not.toBeBusy();
  });

  it("a share sheet that cannot open shows a plain line and leaves no file", async () => {
    const csv = memoryCsvShare({ available: false });
    await renderInvoicing(fakeApi(routesFor()), { csvShare: csv.deps });
    await openInvoices();
    await user().press(screen.getByTestId("invoicing-export-invoices"));
    await settle();
    expect(screen.getByTestId("invoicing-action-error")).toHaveTextContent(
      "We could not prepare that file. Try again.",
    );
    expect(csv.files.size).toBe(0);
  });

  it.each(["light", "dark"] as const)(
    "the settings section and the exports use no red token at rest in %s",
    async (scheme) => {
      await renderInvoicing(fakeApi(routesFor()), { scheme });
      await openSettings();
      const tokens = scheme === "light" ? light : dark;
      const serialized = treeText();
      expect(serialized).not.toContain(tokens.colors["status.danger.text"]);
      expect(serialized).not.toContain(tokens.colors["status.danger.bg"]);
      expect(serialized).not.toContain(tokens.colors["status.danger.border"]);
      expect(serialized).not.toContain(tokens.colors["status.danger.solid"]);
    },
  );
});

/**
 * Offline on a phone that keeps changes (owner, 11 December 2026): the page as its route wraps it
 * (`InvoicingReading`), the work log list put back from the sealed cache and nothing else.
 */
async function offlineWorkLog(
  api: ReturnType<typeof fakeApi>,
  {
    held = true,
    wrapped = true,
    logRequest,
  }: { held?: boolean; wrapped?: boolean; logRequest?: string } = {},
) {
  const phone = memoryOutboxDevice();
  const queryClient = testQueryClient();
  if (held) {
    queryClient.setQueryData(queryKeys.workLogs(), AppWorkLogEntryList.parse(WORK_LOGS), {
      updatedAt: FIXED_NOW().getTime() - 3_600_000,
    });
  }
  const shell: Shell = {
    offline: true,
    saved: { savedAt: FIXED_NOW().getTime() - 3_600_000 },
    restoringSaved: false,
    signOut: jest.fn(),
    retry: jest.fn(),
    marketingOrigin: "https://m.test.invalid",
    webAppOrigin: "https://app.test.invalid",
  };
  const page = (
    <Invoicing
      onSignOut={shell.signOut}
      marketingOrigin="https://m.test.invalid"
      onOpenSelfAssessment={jest.fn()}
      logRequest={logRequest}
      now={FIXED_NOW}
    />
  );
  const { ui } = withApi(
    <OutboxProvider device={phone.device} api={null} queryClient={queryClient} offline>
      <ThemeProvider scheme="light">
        <ShellContext.Provider value={shell}>
          {wrapped ? <InvoicingReading>{page}</InvoicingReading> : page}
        </ShellContext.Provider>
      </ThemeProvider>
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await settle();
  return phone;
}

describe("Invoicing screen: the work log offline (owner, 11 December 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("restored with the work log alone: the list under the saved figures notice, no figures strip, invoices or delete", async () => {
    const api = fakeApi(routesFor());
    await offlineWorkLog(api);
    expect(screen.getByTestId("saved-figures-notice")).toBeOnTheScreen();
    expect(screen.getByText(ENTRY_UNBILLED_1.description)).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing-strip")).toBeNull();
    expect(screen.queryByTestId("invoicing-sections")).toBeNull();
    expect(screen.queryByTestId(`work-log-list-delete-${ENTRY_UNBILLED_1.id}`)).toBeNull();
    expect(screen.getByTestId(`work-log-list-edit-${ENTRY_UNBILLED_1.id}`)).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });

  it("opened from Log work with no work log list held, shows Offline rather than an endless skeleton", async () => {
    const api = fakeApi(routesFor());
    // The page itself, without its route's wrapper: its own gate decides, not the wrapper's.
    await offlineWorkLog(api, { held: false, wrapped: false, logRequest: "1" });
    expect(screen.getByText(OFFLINE_HEADING)).toBeOnTheScreen();
    expect(screen.queryByTestId("work-log-sheet")).toBeNull();
    expect(api.calls).toEqual([]);
  });

  it("opened from Log work with the work log list held, opens the add sheet that keeps the entry", async () => {
    const api = fakeApi(routesFor());
    await offlineWorkLog(api, { logRequest: "1" });
    expect(screen.getByTestId("work-log-sheet")).toBeOnTheScreen();
    expect(screen.getByTestId("work-log-entry-form-later")).toHaveTextContent(
      OFFLINE_EDITS.formNote,
    );
  });

  it("Log work keeps the entry on the phone: nothing sent, the toast says so, the row shows Not sent yet", async () => {
    jest.spyOn(Crypto, "randomUUID").mockReturnValue("00000000-0000-4000-8000-000000000901");
    const api = fakeApi(routesFor());
    const phone = await offlineWorkLog(api);
    await user().press(screen.getByTestId("invoicing-add-work-log"));
    expect(screen.getByTestId("work-log-entry-form-later")).toHaveTextContent(
      OFFLINE_EDITS.formNote,
    );
    // The default rate is in the invoicing settings, which stay off the phone.
    expect(screen.getByTestId("work-log-entry-form-rate").props.value).toBe("");
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Schema audit");
    await user().clear(screen.getByTestId("work-log-entry-form-hours"));
    await user().type(screen.getByTestId("work-log-entry-form-hours"), "2");
    await user().type(screen.getByTestId("work-log-entry-form-rate"), "75");
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(api.calls).toEqual([]);
    expect(screen.getByTestId("invoicing-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
    const localId = "local-00000000-0000-4000-8000-000000000901";
    expect(screen.getByTestId(`work-log-list-not-sent-${localId}`)).toHaveTextContent(
      OFFLINE_EDITS.notSent,
    );
    // 2 hours at £75 an hour: 2 x 75 = £150.
    expect(screen.getByTestId(`work-log-list-amount-${localId}`)).toHaveTextContent("£150");
    expect(phone.saved()).toEqual([
      expect.objectContaining({
        kind: "workLog.add",
        target: localId,
        idempotencyKey: "00000000-0000-4000-8000-000000000901",
        body: expect.objectContaining({
          description: "Schema audit",
          hoursWorked: 2,
          hourlyRate: 75,
        }),
      }),
    ]);
  });

  it("Edit keeps the change on the phone against the version read, and the row says Not sent yet", async () => {
    const api = fakeApi(routesFor());
    const phone = await offlineWorkLog(api);
    await user().press(screen.getByTestId(`work-log-list-edit-${ENTRY_UNBILLED_2.id}`));
    await user().clear(screen.getByTestId("work-log-entry-form-hours"));
    await user().type(screen.getByTestId("work-log-entry-form-hours"), "6");
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(api.calls).toEqual([]);
    // 6 hours at £80 an hour: 6 x 80 = £480.
    expect(screen.getByTestId(`work-log-list-amount-${ENTRY_UNBILLED_2.id}`)).toHaveTextContent(
      "£480",
    );
    expect(screen.getByTestId(`work-log-list-not-sent-${ENTRY_UNBILLED_2.id}`)).toBeOnTheScreen();
    expect(phone.saved()).toEqual([
      expect.objectContaining({
        kind: "workLog.update",
        target: ENTRY_UNBILLED_2.id,
        body: expect.objectContaining({ hoursWorked: 6 }),
        base: expect.objectContaining({ hoursWorked: 5.5 }),
        version: ENTRY_UNBILLED_2.updatedAt,
      }),
    ]);
  });
});

/** The padding either side of the content of the scroll view inside this view. */
const sideIn = (testID: string) => {
  const elements = hostElements();
  const at = elements.findIndex((node) => node.props.testID === testID);
  const scroller = elements.slice(at).find((node) => node.type === "RCTScrollView");
  const style: unknown = scroller?.props.contentContainerStyle;
  if (!isStyle(style)) {
    throw new Error(`expected a scrolling page in ${testID}`);
  }
  return Number(viewStyle(style).paddingHorizontal);
};

/** Invoicing online, on a phone that keeps changes, with Flump out of reach for writes. */
async function unreachableWorkLog(overrides: Record<string, FakeRoute>) {
  const api = fakeApi(routesFor({ overrides }));
  const phone = memoryOutboxDevice();
  const queryClient = testQueryClient();
  // The network is up: the shell is online, and only the save finds Flump out of reach.
  const shell: Shell = {
    offline: false,
    signOut: jest.fn(),
    retry: jest.fn(),
    marketingOrigin: "https://m.test.invalid",
    webAppOrigin: "https://app.test.invalid",
  };
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={false}
    >
      <ThemeProvider scheme="light">
        <ShellContext.Provider value={shell}>
          <Invoicing
            onSignOut={shell.signOut}
            marketingOrigin="https://m.test.invalid"
            onOpenSelfAssessment={jest.fn()}
            now={FIXED_NOW}
          />
        </ShellContext.Provider>
      </ThemeProvider>
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await screen.findByTestId("invoicing-strip");
  return phone;
}

describe("Invoicing screen: the work log when Flump cannot be reached online (device check, 16 December 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("Log work keeps the entry, and the toast says it is kept, never Work entry added", async () => {
    jest.spyOn(Crypto, "randomUUID").mockReturnValue("00000000-0000-4000-8000-000000000902");
    const phone = await unreachableWorkLog({ "POST /work-logs": () => fail("unavailable") });
    await user().press(screen.getByTestId("invoicing-add-work-log"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Schema audit");
    await user().clear(screen.getByTestId("work-log-entry-form-hours"));
    await user().type(screen.getByTestId("work-log-entry-form-hours"), "2");
    await user().clear(screen.getByTestId("work-log-entry-form-rate"));
    await user().type(screen.getByTestId("work-log-entry-form-rate"), "75");
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    // Only what the save does counts (an earlier test's calls may still be held).
    scrollTo.mockClear();
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("invoicing-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
    // It stays in the page, at its top, so the page goes to it.
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
    expect(screen.queryByText(WORK_LOG_FORM.addedToast)).toBeNull();
  });

  it("an edit is kept, and the toast says it is kept, never Saved", async () => {
    const phone = await unreachableWorkLog({
      [`PATCH /work-logs/${ENTRY_UNBILLED_1.id}`]: () => fail("server", 503),
    });
    await user().press(screen.getByTestId(`work-log-list-edit-${ENTRY_UNBILLED_1.id}`));
    await user().clear(screen.getByTestId("work-log-entry-form-description"));
    await user().type(screen.getByTestId("work-log-entry-form-description"), "Design review");
    await user().press(screen.getByTestId("work-log-entry-form-submit"));
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("invoicing-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(screen.queryByText(WORK_LOG_FORM.savedToast)).toBeNull();
  });
});

describe("Invoicing screen on a tablet (tablet plan, piece 3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    // A tablet at the normal text size, so the strip's figures may sit side by side.
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await screen.findByTestId("invoicing-strip");
    // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
    await layOutScreen("invoicing", 839);
    expect(pageContentSide()).toBe(60);
    // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
    await layOutScreen("invoicing", 840);
    expect(pageContentSide()).toBe(40);
    await layOutScreen("invoicing", 1376);
    expect(pageContentSide()).toBe(88);
  });

  it("the four figures sit in one row from 840, as web's strip of four, two by two below", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await screen.findByTestId("invoicing-strip");
    const hours = screen.getByTestId("invoicing-strip-unbilled-hours");
    for (const width of [839, 840, 839]) {
      await layOutScreen("invoicing", width);
      expect(styleOf("invoicing-strip-unbilled-hours").flexBasis).toBe(width < 840 ? "40%" : 0);
      expect(screen.getByTestId("invoicing-strip-unbilled-hours")).toBe(hours);
    }
  });

  it("keeps the section, typed settings and their focus as the tablet turns, the fields three across from 840", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await openSettings();
    await layOutScreen("invoicing", 1024);
    const name = settingsField("business-name");
    await user().clear(name);
    await user().type(name, "Ada Works");
    for (const width of [839, 840]) {
      await layOutScreen("invoicing", width);
      expect(styleOf("invoicing-settings-form-fields").flexWrap).toBe(
        width < 840 ? undefined : "wrap",
      );
      expect(screen.getByTestId("invoicing-settings-section")).toBeOnTheScreen();
      expect(settingsField("business-name")).toBe(name);
      expect(name.props.value).toBe("Ada Works");
    }
  });

  it("the invoices stay one under another, full width as web's list, each card's totals four across from 840", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await openInvoices();
    const id = card(ISSUED);
    await layOutScreen("invoicing", 839);
    expect(styleOf(`${id}-totals`).flexWrap).toBeUndefined();
    await layOutScreen("invoicing", 840);
    expect(styleOf(`${id}-totals`).flexWrap).toBe("wrap");
    expect(styleOf(`${id}-subtotal-row`)).toMatchObject({ width: "25%" });
    // The cards themselves keep the section's one column (web's invoiceCardList), 16 apart.
    expect(styleOf("invoicing-invoices-section")).toMatchObject({ gap: 16 });
    expect(styleOf("invoicing-invoices-section").flexDirection).toBeUndefined();
  });

  it("a sheet keeps one column on a wide page", async () => {
    await renderInvoicing(fakeApi(routesFor()));
    await screen.findByTestId("invoicing-strip");
    await layOutScreen("invoicing", 1024);
    await user().press(screen.getByTestId("invoicing-add-work-log"));
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
    await layOutScreen("work-log-sheet", 1024);
    // The sheet's 720 column in the middle: (1024 - 720) / 2 = 152 either side, never the 40 of
    // a wide page.
    expect(sideIn("work-log-sheet")).toBe(152);
  });

  it("stops a running timer: the time is saved, said once, and the timer and work log read again", async () => {
    let running = true;
    const timer = {
      id: "44444444-4444-4444-8444-444444444401",
      startedAt: "2026-11-21T09:00:00.000Z",
      description: "Backend contract wiring",
      clientName: null,
      hourlyRate: 80,
      workLogEntryId: ENTRY_UNBILLED_2.id,
      createdAt: "2026-11-21T09:00:00.000Z",
      updatedAt: "2026-11-21T09:00:00.000Z",
    };
    const stop = jest.fn(() => {
      running = false;
      // 5.5 h + 1.25 h = 6.75 h; 6.75 x £80 = £540.
      return {
        entry: { ...ENTRY_UNBILLED_2, hoursWorked: 6.75, amount: 540 },
        hoursAdded: 1.25,
        savedAs: "added",
      };
    });
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /work-timer": () => ({ timer: running ? timer : null }),
          "POST /work-timer/stop": stop,
        },
      }),
    );
    await renderInvoicing(api);
    await screen.findByTestId("work-timer-stop");
    expect(screen.getByText("Adds to the entry from 19 Nov 2026.")).toBeOnTheScreen();
    const workLogReads = () => api.calls.filter((c) => c.path.startsWith("/work-logs")).length;
    const before = workLogReads();

    await user().press(screen.getByTestId("work-timer-stop"));
    await settle();
    expect(stop).toHaveBeenCalledTimes(1);
    // The stop names the timer shown, so one started since on another device is left running.
    expect(api.calls.find((c) => c.path === "/work-timer/stop")?.body).toEqual({ id: timer.id });
    expect(screen.getByText("Saved 1.25 hours to Backend contract wiring.")).toBeOnTheScreen();
    expect(await screen.findByTestId("work-timer-start")).toBeOnTheScreen();
    expect(workLogReads()).toBeGreaterThan(before);
  });

  it("a stop of a timer already stopped elsewhere says so and shows the timer as stopped", async () => {
    let running = true;
    const api = fakeApi(
      routesFor({
        overrides: {
          "GET /work-timer": () => ({
            timer: running
              ? {
                  id: "44444444-4444-4444-8444-444444444402",
                  startedAt: "2026-11-21T09:00:00.000Z",
                  description: "Audit",
                  clientName: null,
                  hourlyRate: 80,
                  workLogEntryId: null,
                  createdAt: "2026-11-21T09:00:00.000Z",
                  updatedAt: "2026-11-21T09:00:00.000Z",
                }
              : null,
          }),
          "POST /work-timer/stop": () => {
            running = false;
            return fail("client", 404);
          },
        },
      }),
    );
    await renderInvoicing(api);
    await user().press(await screen.findByTestId("work-timer-stop"));
    await settle();
    expect(screen.getByTestId("work-timer-error")).toHaveTextContent(
      "This timer was already stopped or discarded, perhaps on another device.",
    );
    expect(await screen.findByTestId("work-timer-start")).toBeOnTheScreen();
  });
});

describe("Invoicing outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("names no UK tax year and offers nothing about Self Assessment", async () => {
    await renderInvoicing(
      fakeApi(
        routesFor({
          overrides: { "GET /user-profile": () => ({ ...SELF_EMPLOYED, country: "IE" }) },
        }),
      ),
    );
    expect(await screen.findByTestId("invoicing-strip")).toBeOnTheScreen();
    await openInvoices();
    expect(screen.getByTestId(card(PAID))).toBeOnTheScreen();
    expect(treeText()).not.toMatch(/2026\/27|Self Assessment|HMRC|GOV\.UK|Making Tax Digital/);
  });
});

describe("Invoicing while Self Assessment is closed", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("offers nothing that adds an invoice to it or opens it", async () => {
    await renderInvoicing(
      fakeApi(
        routesFor({ overrides: { "GET /features": () => ({ features: ["workLog", "pay"] }) } }),
      ),
    );
    await openInvoices();
    expect(screen.getByTestId(card(PAID))).toBeOnTheScreen();
    expect(screen.queryByText(INVOICE_CARD.syncToTax)).toBeNull();
    expect(screen.queryByText(INVOICE_CARD.viewSelfAssessment)).toBeNull();
    await fireEvent.press(within(screen.getByTestId(card(ISSUED))).getByText("Mark as paid"));
    expect(await screen.findByTestId("mark-paid-form")).toBeOnTheScreen();
    expect(screen.queryByTestId("mark-paid-form-add-to-tax")).toBeNull();
  });
});
