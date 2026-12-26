import { AI_DATA_SETS } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { STAGED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert, Dimensions, Linking } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import { onTheWire } from "../../data/importsTestData";
import type { McpConnection } from "../../data/mcpConnections";
import type { McpTokenItem } from "../../data/mcpTokens";
import { trackAppEvent } from "../../data/visitCounting";
import type { ClipboardWriter } from "../../device/clipboard";
import { stringProp } from "../../testing/hostTree";
import { hostElements } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ConnectAi } from "./ConnectAi";

jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

const SAMPLE_PREFIX = ["flump", "pat", "aaaa...aaaa"].join("_");
const GUIDE_URL = "https://marketing.test.invalid/features/ai-connection#setup";
const SERVER_URL = "https://api.test.invalid/mcp";

const token = (overrides: Partial<McpTokenItem> = {}): McpTokenItem => ({
  id: "00000000-0000-4000-8000-000000000718",
  name: "Claude Desktop",
  tokenPrefix: SAMPLE_PREFIX,
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
  expiresAt: null,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-11-01T00:00:00.000Z",
  isRevoked: false,
  isExpired: false,
  ...overrides,
});

const samplePack = (isAnonymized: boolean) => ({
  metadata: {
    generatedAt: "2026-11-13T10:00:00.000Z",
    schemaVersion: "1.0.0" as const,
    isAnonymized,
    currency: "GBP",
  },
  baseline: { userId: "anonymous-user" },
  observations: [],
  portfolio: {
    netWorth: 0,
    totalAssets: 0,
    homeEstimate: 0,
    totalLiabilities: 0,
    totalLiquidCash: 0,
    totalInvestments: 0,
    totalPensions: 0,
    totalConsumerDebt: 0,
    totalMortgageBalance: 0,
    totalStudentLoans: 0,
    totalSavings: 0,
    monthlySavingsContributions: 0,
    weightedSavingsRate: null,
    monthlyHistory: [],
    netWorthBasis: {
      countProperty: true,
      countStudentLoan: false,
      countPension: true,
    },
    netWorthLeavesOut: [],
    accounts: [],
  },
  debtSummary: {
    consumerDebts: [],
    totalStartingDebtGbp: 0,
    monthlyMinimumsGbp: null,
    monthlyMinimumsEstimated: false,
    debtFreeDate: null,
    debtFreeDateUnknownReason: null,
    totalInterestGbp: null,
    avalancheVsSnowballComparison: null,
    promoCliffAlerts: [],
  },
  budgetSummary: {
    monthlyIncome: null,
    essentialBillsMonthly: null,
    discretionarySpendMonthly: null,
    plannedSavingsMonthly: null,
    monthlySurplus: null,
    safeToSpend: null,
    emergencyRunwayMonths: null,
    entries: [],
  },
  taxSummary: { currentTaxYear: "2026/27", ukTaxCalculation: {} },
  isaAllowance: { allowanceGbp: 20_000, usedGbp: null, remainingGbp: null },
});

function fakeClipboard(): ClipboardWriter & { copy: jest.Mock } {
  return { copy: jest.fn(async () => true) };
}

const onOpenImports = jest.fn();

/** AI data access with one set shared and names hidden. */
const SHARING = {
  dataSets: ["budget"],
  showPersonalDetails: false,
  version: 1,
  updatedAt: "2026-12-20T10:00:00.000Z",
};

function renderScreen(
  api: ReturnType<typeof fakeApi> | null,
  options: {
    offline?: boolean;
    clipboard?: ClipboardWriter;
    queryClient?: ReturnType<typeof testQueryClient>;
  } = {},
) {
  const onRetry = jest.fn();
  const onSignOut = jest.fn();
  const clipboard = options.clipboard ?? fakeClipboard();
  const content = (
    <MotionProvider>
      <ConnectAi
        offline={options.offline ?? false}
        onRetry={onRetry}
        onSignOut={onSignOut}
        marketingOrigin="https://marketing.test.invalid"
        guideUrl={GUIDE_URL}
        serverUrl={SERVER_URL}
        onOpenImports={onOpenImports}
        clipboard={clipboard}
      />
    </MotionProvider>
  );
  const { ui, queryClient } = withApi(
    content,
    api?.client ?? null,
    options.queryClient ?? testQueryClient(),
  );
  return { ui, queryClient, clipboard, onRetry, onSignOut };
}

/** Waits for the loaded list and the set-up steps. */
async function openLoadedScreen() {
  await screen.findByTestId("active-tokens-table");
  await screen.findByTestId("mcp-server-url");
}

/** The loaded screen with a token listed, for the large text checks. */
function loadedScreen() {
  const api = fakeApi({ "GET /mcp-tokens": () => [token()] });
  const ui = (
    <ApiProvider client={api.client} queryClient={testQueryClient()}>
      <MotionProvider>
        <ConnectAi
          offline={false}
          onRetry={() => {}}
          onSignOut={() => {}}
          marketingOrigin="https://marketing.test.invalid"
          guideUrl={GUIDE_URL}
          serverUrl={SERVER_URL}
          onOpenImports={onOpenImports}
          clipboard={fakeClipboard()}
        />
      </MotionProvider>
    </ApiProvider>
  );
  return { ui, ready: openLoadedScreen };
}

const openExport = () => userEvent.setup().press(screen.getByTestId("context-pack-toggle"));

describe("ConnectAi", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("counts Connect AI opened, once", async () => {
    jest.mocked(trackAppEvent).mockClear();
    const api = fakeApi({ "GET /mcp-tokens": () => [] });
    const { ui } = renderScreen(api);
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("ai-connection-facts")).toBeOnTheScreen());
    expect(jest.mocked(trackAppEvent).mock.calls).toEqual([[{ name: "connect-ai-open" }]]);
  });

  it("shows the three steps in page order, with no way to make a token and no token section", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () => fakePage([], null),
    });
    const { ui, clipboard } = renderScreen(api);
    await render(ui);
    await screen.findByTestId("connected-apps-empty");
    expect(screen.getAllByText(/^Step \d/).map((t) => stringProp(t, "children"))).toEqual([
      "Step 1: What AI can use",
      "Step 2: Add Flump to your AI app",
      "Step 3: Connected apps",
    ]);
    expect(screen.queryByTestId("saved-tokens-card")).toBeNull();
    expect(screen.queryByText(/create.*token/i)).toBeNull();

    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Copy the address" }));
    expect(clipboard.copy).toHaveBeenCalledWith(SERVER_URL);
    expect(screen.getByText("Address copied")).toBeOnTheScreen();
    jest.mocked(clipboard.copy).mockResolvedValueOnce(false);
    await user.press(screen.getByRole("button", { name: "Copy the address" }));
    expect(
      await screen.findByText("Could not copy to the clipboard on this device."),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole("link", { name: "Connect AI on the Flump website" }));
    expect(Linking.openURL).toHaveBeenCalledWith(GUIDE_URL);
  });

  it("asks before disconnecting via ConfirmDialog, handles Cancel, Confirm and revoke failures", async () => {
    let shouldFailRevoke = true;
    const api = fakeApi({
      "GET /mcp-tokens": () => [token()],
      "DELETE /mcp-tokens/00000000-0000-4000-8000-000000000718": () => {
        if (shouldFailRevoke) {
          fail("server", 500);
        }
        return;
      },
    });
    const { ui } = renderScreen(api);
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("active-tokens-table")).toBeOnTheScreen());

    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Disconnect Claude Desktop" }));
    expect(Alert.alert).toHaveBeenCalledWith(
      "Disconnect Claude Desktop?",
      "The assistant using this token loses access straight away. This cannot be undone.",
      expect.any(Array),
      expect.objectContaining({ cancelable: true }),
    );

    // Cancel does nothing.
    const buttons1 = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
    await act(async () => {
      buttons1?.find((b) => b.text === "Cancel")?.onPress?.();
    });
    expect(api.calls.filter((c) => c.method === "DELETE")).toEqual([]);
    expect(screen.getByText("Active")).toBeOnTheScreen();

    // Confirm when backend fails keeps the token Active and shows REVOKE_FAILED.
    await user.press(screen.getByRole("button", { name: "Disconnect Claude Desktop" }));
    const buttons2 = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
    await act(async () => {
      buttons2?.find((b) => b.text === "Disconnect")?.onPress?.();
    });
    await waitFor(() =>
      expect(screen.getByTestId("mcp-revoke-error")).toHaveTextContent(
        "The token could not be disconnected. Try again in a moment.",
      ),
    );
    expect(screen.getByText("Active")).toBeOnTheScreen();

    // Confirm when backend succeeds marks the token Disconnected and shows the toast.
    shouldFailRevoke = false;
    await user.press(screen.getByRole("button", { name: "Disconnect Claude Desktop" }));
    const buttons3 = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
    await act(async () => {
      buttons3?.find((b) => b.text === "Disconnect")?.onPress?.();
    });
    await waitFor(() => expect(screen.getByText("Disconnected")).toBeOnTheScreen());
    expect(screen.getByText("Token disconnected")).toBeOnTheScreen();
  });

  it("copies an anonymised summary by default, respects the switch, and handles export failures", async () => {
    let failExport = false;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      // Names and details are shown to AI, so the summary offers its switch.
      "GET /ai-data-access": () => ({ ...SHARING, showPersonalDetails: true }),
      "GET /mcp-tokens/context-pack?anonymize=true": () => {
        if (failExport) {
          fail("server", 500);
        }
        return { pack: samplePack(true), markdown: "# Anonymised summary" };
      },
      "GET /mcp-tokens/context-pack?anonymize=false": () => ({
        pack: samplePack(false),
        markdown: "# Named summary",
      }),
    });
    const { ui, clipboard } = renderScreen(api);
    await render(ui);
    await screen.findByTestId("context-pack-toggle");
    await openExport();

    const user = userEvent.setup();
    await user.press(screen.getByTestId("copy-context-pack-btn"));
    await waitFor(() =>
      expect(clipboard.copy).toHaveBeenCalledWith("# Anonymised summary", {
        sensitive: true,
      }),
    );
    expect(screen.getByText("Summary copied")).toBeOnTheScreen();

    await user.press(
      screen.getByRole("switch", {
        name: "Hide names and details in the summary",
      }),
    );
    await user.press(screen.getByTestId("copy-context-pack-btn"));
    await waitFor(() =>
      expect(clipboard.copy).toHaveBeenCalledWith("# Named summary", {
        sensitive: true,
      }),
    );

    failExport = true;
    await user.press(
      screen.getByRole("switch", {
        name: "Hide names and details in the summary",
      }),
    );
    await user.press(screen.getByTestId("copy-context-pack-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("summary-error")).toHaveTextContent(
        "The summary could not be loaded. Try again in a moment.",
      ),
    );
  });

  it("holds back the summary until a set is shared", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => ({ ...SHARING, dataSets: [], version: 0, updatedAt: null }),
      "PUT /ai-data-access": () => SHARING,
    });
    const { ui } = renderScreen(api);
    await render(ui);
    await screen.findByTestId("ai-access-all");
    await openExport();
    expect(await screen.findByTestId("export-needs-data")).toHaveTextContent(
      "Turn on at least one item in What AI can use before you export a summary.",
    );
    expect(screen.getByTestId("copy-context-pack-btn")).toBeDisabled();
    // Names and details are off, so the summary offers no switch.
    expect(screen.queryByTestId("mcp-anonymize-toggle")).toBeNull();

    await userEvent
      .setup()
      .press(screen.getByRole("switch", { name: /^Let AI use my Flump data/ }));
    await waitFor(() => expect(screen.getByTestId("copy-context-pack-btn")).toBeEnabled());
    expect(api.calls.find((c) => c.method === "PUT")).toEqual({
      method: "PUT",
      path: "/ai-data-access",
      body: { dataSets: AI_DATA_SETS, showPersonalDetails: false, version: 0 },
    });
    expect(screen.getByText("Saved")).toBeOnTheScreen();
    expect(screen.queryByTestId("export-needs-data")).toBeNull();
  });

  it("shows Offline and sends no request when restored offline", async () => {
    const api = fakeApi({ "GET /mcp-tokens": () => [] });
    const { ui } = renderScreen(api, { offline: true });
    await render(ui);

    expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });

  it("shows ErrorState with Try again on a failed load (never an empty token list)", async () => {
    let shouldFail = true;
    const api = fakeApi({
      "GET /mcp-tokens": () => {
        if (shouldFail) {
          fail("server", 503);
        }
        return [token()];
      },
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId("connect-ai-error")).toBeOnTheScreen());
    expect(screen.queryByTestId("ai-app-setup")).toBeNull();

    shouldFail = false;
    await userEvent.setup().press(screen.getByTestId("connect-ai-retry"));
    await waitFor(() => expect(screen.getByTestId("active-tokens-table")).toBeOnTheScreen());
  });

  it("shows TermsRequired when the backend answers 403 terms_not_accepted", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => fail("forbidden", 403, "terms_not_accepted"),
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() =>
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice",
        }),
      ).toBeOnTheScreen(),
    );
  });

  it("handles 404 on token list gracefully without hiding summary export", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => fail("not-found", 404),
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await screen.findByTestId("context-pack-toggle");
    await openExport();
    expect(screen.getByTestId("copy-context-pack-btn")).toBeOnTheScreen();
    expect(screen.getByTestId("ai-app-setup")).toBeOnTheScreen();
    expect(screen.queryByTestId("saved-tokens-card")).toBeNull();
  });

  it("shows the skeleton, never an empty list, when it comes back online", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => new Promise<never>(() => {}),
    });
    const queryClient = testQueryClient();
    const offline = renderScreen(api, { offline: true, queryClient });
    const view = await render(offline.ui);
    expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();

    await view.rerender(renderScreen(api, { offline: false, queryClient }).ui);
    expect(await screen.findByTestId("connect-ai-loading")).toBeOnTheScreen();
    expect(screen.queryByTestId("connected-apps-card")).toBeNull();
  });

  it("holds at 200% text", async () => {
    const { ui, ready } = loadedScreen();
    await expectHoldsAtDoubleText(ui, { ready });
  });

  it("at 200% text on a 320 point phone, the long prefix and address wrap and nothing is fixed wider", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2 });
    const { ui, ready } = loadedScreen();
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        {ui}
      </ThemeProvider>,
    );
    await ready();

    for (const long of [screen.getByText(SAMPLE_PREFIX), screen.getByTestId("mcp-server-url")]) {
      expect(long.props.numberOfLines).toBeUndefined();
      expect(textStyle(long.props.style)).toMatchObject({
        alignSelf: "stretch",
      });
    }
    // No box anywhere is set to a width (or minimum width) a 320 point screen cannot hold.
    const tooWide: Array<string> = [];
    for (const element of hostElements()) {
      const box = viewStyle(element.props.style);
      for (const size of [box.width, box.minWidth]) {
        if (typeof size === "number" && size > 320) {
          tooWide.push(`${element.type} ${size}`);
        }
      }
    }
    expect(tooWide).toEqual([]);
  });
});

describe("ConnectAi connected apps", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  const APP_ID = "00000000-0000-4000-8000-000000000821";
  const app = (over: Partial<McpConnection> = {}): McpConnection => ({
    id: APP_ID,
    clientId: "https://claude.example/client.json",
    clientName: "Claude",
    status: "pending",
    allowProposals: false,
    lastUsedAt: null,
    totalToolCalls: 0,
    createdAt: "2026-12-21T09:00:00.000Z",
    approvedAt: null,
    revokedAt: null,
    updatedAt: "2026-12-21T09:00:00.000Z",
    ...over,
  });

  it("lists an app waiting for approval and approves it after confirmation", async () => {
    let approved = false;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () =>
        fakePage(
          [
            approved
              ? app({
                  status: "approved",
                  approvedAt: "2026-12-21T10:00:00.000Z",
                })
              : app(),
          ],
          null,
        ),
      [`POST /mcp-connections/${APP_ID}/approve`]: () => {
        approved = true;
        return app({
          status: "approved",
          approvedAt: "2026-12-21T10:00:00.000Z",
        });
      },
    });
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style !== "cancel")?.onPress?.();
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId(`connected-app-${APP_ID}`)).toBeOnTheScreen());
    expect(screen.getByText("Waiting for approval")).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByTestId(`approve-app-${APP_ID}`));
    expect(alertSpy).toHaveBeenCalledWith(
      "Approve Claude?",
      expect.stringContaining("What AI can use"),
      expect.anything(),
      expect.anything(),
    );
    await waitFor(() => expect(screen.getByText("Approved")).toBeOnTheScreen());
    expect(
      api.calls.some((c) => c.method === "POST" && c.path === `/mcp-connections/${APP_ID}/approve`),
    ).toBe(true);
    expect(api.calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("holds back Approve until something is shared under What AI can use", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => ({
        ...SHARING,
        dataSets: [],
        version: 0,
        updatedAt: null,
      }),
      "GET /mcp-connections": () => fakePage([app()], null),
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId("connected-apps-needs-data")).toBeOnTheScreen());
    expect(screen.getByTestId(`approve-app-${APP_ID}`)).toBeDisabled();
  });

  it("opens a closed Connected apps when approving at the top fails, with the reason", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () => fakePage([app()], null),
      [`POST /mcp-connections/${APP_ID}/approve`]: () =>
        fail("client", 409, "ai_data_access_required"),
      [`DELETE /mcp-connections/${APP_ID}`]: () => fail("server"),
    });
    jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style !== "cancel")?.onPress?.();
    });
    const { ui } = renderScreen(api);
    await render(ui);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("connected-apps-toggle"));
    expect(screen.getByTestId("connected-apps-toggle")).toBeCollapsed();
    await user.press(screen.getByTestId("waiting-app-approve"));
    await waitFor(() => expect(screen.getByTestId("connected-apps-toggle")).toBeExpanded());
    expect(screen.getByTestId("waiting-app-request-error")).toHaveTextContent(
      CONNECTED_APPS.needsData,
    );
    // A later failure in the list is said there only.
    await user.press(screen.getByTestId(`disconnect-app-${APP_ID}`));
    await waitFor(() =>
      expect(screen.getByTestId("connected-apps-error")).toHaveTextContent(
        CONNECTED_APPS.disconnectFailed,
      ),
    );
    expect(screen.queryByTestId("waiting-app-request-error")).toBeNull();
  });

  it("offers signing in again once, where they approved, when the last sign-in is too old", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () => fakePage([app()], null),
      [`POST /mcp-connections/${APP_ID}/approve`]: () =>
        fail("client", 403, "recent_login_required"),
    });
    jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style !== "cancel")?.onPress?.();
    });
    const { ui } = renderScreen(api);
    await render(ui);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("waiting-app-approve"));
    await waitFor(() =>
      expect(screen.getByTestId("waiting-app-request-error")).toHaveTextContent(RECENT_LOGIN),
    );
    expect(screen.getAllByRole("button", { name: "Sign in again" })).toHaveLength(1);
    expect(screen.queryByTestId("connected-apps-error")).toBeNull();
    await user.press(screen.getByTestId(`approve-app-${APP_ID}`));
    await waitFor(() =>
      expect(screen.getByTestId("connected-apps-error")).toHaveTextContent(RECENT_LOGIN),
    );
    expect(screen.getAllByRole("button", { name: "Sign in again" })).toHaveLength(1);
    expect(screen.queryByTestId("waiting-app-request-error")).toBeNull();
  });

  it("offers signing in again when sharing more is refused for an old sign-in", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => ({ ...SHARING, dataSets: [], version: 0, updatedAt: null }),
      "PUT /ai-data-access": () => fail("client", 403, "recent_login_required"),
      "GET /mcp-connections": () => fakePage([], null),
    });
    const { ui } = renderScreen(api);
    await render(ui);
    await userEvent.setup().press(await screen.findByTestId("ai-access-all"));
    await waitFor(() =>
      expect(screen.getByTestId("ai-data-access-error")).toHaveTextContent(RECENT_LOGIN),
    );
    expect(screen.getAllByRole("button", { name: "Sign in again" })).toHaveLength(1);
    expect(screen.getByTestId("ai-access-all")).not.toBeChecked();
  });

  it("opens a closed Connected apps from See the apps waiting", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () =>
        fakePage([app(), app({ id: "00000000-0000-4000-8000-000000000822" })], null),
    });
    const { ui } = renderScreen(api);
    await render(ui);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("connected-apps-toggle"));
    await user.press(screen.getByTestId("waiting-app-see-all"));
    expect(screen.getByTestId("connected-apps-toggle")).toBeExpanded();
  });

  it("offers Imports once an app is approved", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () =>
        fakePage(
          [
            app({
              status: "approved",
              approvedAt: "2026-12-21T10:00:00.000Z",
            }),
          ],
          null,
        ),
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId("connect-ai-imports")).toBeOnTheScreen());
  });

  it("has no Imports section while Imports is not open to the person", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /features": () => ({ features: ["connectAi"] }),
      "GET /mcp-connections": () =>
        fakePage([app({ status: "approved", approvedAt: "2026-12-21T10:00:00.000Z" })], null),
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId(`disconnect-app-${APP_ID}`)).toBeOnTheScreen());
    expect(screen.queryByTestId("connect-ai-imports")).toBeNull();
  });

  it("says an import waits for review even when no app may propose changes now", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () => fakePage([], null),
      "GET /features": () => ({ features: ["imports"] }),
      "GET /imports": () => [onTheWire(STAGED_BATCH)],
    });
    onOpenImports.mockClear();
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId("connect-ai-imports")).toBeOnTheScreen());
    expect(screen.getByText(/An import is waiting for your review/)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "Review it" }));
    expect(onOpenImports).toHaveBeenCalledTimes(1);
  });
});
