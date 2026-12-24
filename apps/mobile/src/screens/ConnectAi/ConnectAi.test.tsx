import { STAGED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { router as appRouter, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import type { ComponentProps } from "react";
import {
  AccessibilityInfo,
  Alert,
  AppState,
  Dimensions,
  Linking,
  ScrollView,
  View,
} from "react-native";
import type { AppStateStatus } from "react-native";
import { createScreenCaptureGuard } from "../../auth/screenCaptureGuard";
import { SessionProvider } from "../../auth/SessionProvider";
import { ApiProvider } from "../../data/ApiProvider";
import type { CacheStore } from "../../data/cacheStore";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import { onTheWire } from "../../data/importsTestData";
import type { McpConnection } from "../../data/mcpConnections";
import type { CreatedMcpToken, McpTokenItem } from "../../data/mcpTokens";
import { createOfflineCache } from "../../data/offlineCache";
import { trackAppEvent } from "../../data/visitCounting";
import type { ClipboardWriter } from "../../device/clipboard";
import { fakeApp } from "../../testing/fakeAppSession";
import { hostElements } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ConnectAi } from "./ConnectAi";

jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

/**
 * Counts the passive effects of the one-time token banner, which run before the screen's own
 * passive effects in the same commit: the token's hold must come before them, in a layout effect,
 * so no frame shows the token without FLAG_SECURE (S18 security review). The banner is otherwise
 * the real one.
 */
const mockBannerPassive = { runs: 0 };
jest.mock("../../components/McpTokenBanner/McpTokenBanner", () => {
  const actual = jest.requireActual<
    typeof import("../../components/McpTokenBanner/McpTokenBanner")
  >("../../components/McpTokenBanner/McpTokenBanner");
  const { createElement, useEffect } = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    McpTokenBanner: (props: ComponentProps<typeof actual.McpTokenBanner>) => {
      useEffect(() => {
        mockBannerPassive.runs += 1;
      });
      return createElement(actual.McpTokenBanner, props);
    },
  };
});

const SAMPLE_PREFIX = ["flump", "pat", "aaaa...aaaa"].join("_");
const SAMPLE_RAW_TOKEN = `flump_pat_${"a".repeat(32)}`;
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

const createdToken = (overrides: Partial<CreatedMcpToken> = {}): CreatedMcpToken => ({
  id: "00000000-0000-4000-8000-000000000719",
  name: "ChatGPT Action",
  tokenPrefix: SAMPLE_PREFIX,
  rawToken: SAMPLE_RAW_TOKEN,
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
  expiresAt: "2027-02-11T10:00:00.000Z",
  createdAt: "2026-11-13T10:00:00.000Z",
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

function memoryStore() {
  const state = { text: null as string | null };
  const store: CacheStore & typeof state = Object.assign(state, {
    read: jest.fn(async () => state.text),
    write: jest.fn(async (text: string) => {
      state.text = text;
    }),
    wipe: jest.fn(async () => {
      state.text = null;
      return true;
    }),
  });
  return store;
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
    subscribeBlur?: (listener: () => void) => () => void;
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
        subscribeBlur={options.subscribeBlur}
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

interface RoutedDeps {
  api: ReturnType<typeof fakeApi>;
  queryClient: ReturnType<typeof testQueryClient>;
}

/** What the routed screen below reads: set by the test before it renders the router. */
let routed: RoutedDeps;

function StackLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}

/** The screen as a route, so blur comes from React Navigation itself (no `subscribeBlur`). */
function RoutedConnectAi() {
  return renderScreen(routed.api, { queryClient: routed.queryClient }).ui;
}

/** Waits for the loaded list, then opens How to connect so the server address shows. */
async function openLoadedScreen() {
  await screen.findByTestId("active-tokens-table");
  await userEvent.setup().press(screen.getByTestId("how-to-connect-toggle"));
  await screen.findByTestId("mcp-server-url");
}

/** Creates one token through the form and waits for its one-time banner. */
async function createOnce() {
  await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());
  const user = userEvent.setup();
  await user.press(screen.getByTestId("generate-token-trigger"));
  await user.press(screen.getByTestId("confirm-generate-token"));
  await waitFor(() => expect(screen.getByTestId("new-token-banner")).toBeOnTheScreen());
}

/** The loaded screen with a token listed and How to connect open, for the large text checks. */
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

  it("renders facts, empty token list hidden, closed How to connect drawer, server URL copy and guide link", async () => {
    const api = fakeApi({ "GET /mcp-tokens": () => [] });
    const { ui, clipboard } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId("ai-connection-facts")).toBeOnTheScreen());
    expect(screen.getByRole("header", { name: "Connect AI" })).toBeOnTheScreen();
    expect(screen.queryByText(/\(preview\)/i)).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByTestId("active-tokens-table")).toBeNull();
    expect(
      screen.getByText("Flump calculates the figures it sends to the assistant."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Names and details stay hidden unless you turn on Show names and details."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Flump has no feature to make payments.")).toBeOnTheScreen();
    expect(
      screen.getByText("Each connection can make up to 60 requests a minute."),
    ).toBeOnTheScreen();

    expect(screen.queryByTestId("set-up-panel")).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("how-to-connect-toggle"));
    expect(screen.getByTestId("set-up-panel")).toBeOnTheScreen();
    expect(screen.getByTestId("mcp-server-url")).toHaveTextContent(SERVER_URL);

    await user.press(screen.getByRole("button", { name: "Copy the server address" }));
    expect(clipboard.copy).toHaveBeenCalledWith(SERVER_URL);
    expect(screen.getByText("Address copied")).toBeOnTheScreen();

    await user.press(screen.getByRole("link", { name: "Connect AI on the Flump website" }));
    expect(Linking.openURL).toHaveBeenCalledWith(GUIDE_URL);
  });

  it("creates an anonymised token with idempotencyKey false, shows it once, and enforces every secrecy rule", async () => {
    const store = memoryStore();
    const queryClient = testQueryClient();
    const offlineCache = createOfflineCache({
      store,
      now: () => Date.now(),
      owner: async () => "owner_hash",
    });
    const stopWatch = offlineCache.watch(queryClient, () => true);

    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    let blurHandler: (() => void) | undefined;
    const subscribeBlur = (cb: () => void) => {
      blurHandler = cb;
      return () => {
        blurHandler = undefined;
      };
    };

    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () =>
        createdToken({
          name: "My Client",
          scopes: ["mcp:read:anonymized", "write:stage"],
        }),
    });
    const { ui, clipboard } = renderScreen(api, { queryClient, subscribeBlur });
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());

    const user = userEvent.setup();
    await user.press(screen.getByTestId("generate-token-trigger"));
    await user.clear(screen.getByLabelText("Connection name"));
    await user.type(screen.getByLabelText("Connection name"), "My Client");
    await user.press(screen.getByTestId("mcp-token-expiry"));
    await user.press(screen.getByText("1 year"));
    await user.press(
      screen.getByRole("switch", {
        name: "Let this connection propose changes for you to review",
      }),
    );
    await user.press(screen.getByTestId("confirm-generate-token"));

    await waitFor(() => expect(screen.getByTestId("new-token-banner")).toBeOnTheScreen());
    expect(screen.getByTestId("new-token-banner-value")).toHaveTextContent(SAMPLE_RAW_TOKEN);
    expect(screen.getByText("Can propose changes")).toBeOnTheScreen();
    expect(screen.getByTestId("connect-ai-imports")).toBeOnTheScreen();
    // "Review imports" opens the phone's own list, not the website.
    await user.press(screen.getByRole("link", { name: "Review imports" }));
    expect(onOpenImports).toHaveBeenCalledTimes(1);

    // Always sends anonymizeInstitutions: true and idempotencyKey: false.
    expect(api.calls.find((c) => c.method === "POST")).toEqual({
      method: "POST",
      path: "/mcp-tokens",
      body: {
        name: "My Client",
        expiryDays: 365,
        anonymizeInstitutions: true,
        allowStaging: true,
      },
    });
    expect(api.request).toHaveBeenCalledWith(
      "/mcp-tokens",
      expect.objectContaining({ idempotencyKey: false }),
    );

    // 1. Clipboard is NEVER touched until the user explicitly presses Copy.
    expect(clipboard.copy).not.toHaveBeenCalled();

    // 2. Smoke check only: the sealed cache holds no token text here. It would pass whatever React
    // Query held; the real guard is `mcpTokens.test.ts` (no MCP read in `CACHED_READS`).
    await act(async () => {
      await Promise.resolve();
    });
    expect(store.text ?? "").not.toContain(SAMPLE_RAW_TOKEN);

    // 3. Plaintext rawToken NEVER enters React Query's query cache or mutation cache.
    const querySerialised = JSON.stringify(queryClient.getQueryCache().getAll());
    const mutationSerialised = JSON.stringify(queryClient.getMutationCache().getAll());
    expect(querySerialised).not.toContain(SAMPLE_RAW_TOKEN);
    expect(mutationSerialised).not.toContain(SAMPLE_RAW_TOKEN);

    // 4. Plaintext rawToken NEVER reaches console logs.
    for (const spy of [logSpy, infoSpy, warnSpy, errorSpy]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(SAMPLE_RAW_TOKEN);
    }

    // Pressing Copy writes the token to the clipboard and shows the toast.
    await user.press(screen.getByTestId("new-token-banner-copy"));
    expect(clipboard.copy).toHaveBeenCalledTimes(1);
    expect(clipboard.copy).toHaveBeenCalledWith(SAMPLE_RAW_TOKEN, {
      sensitive: true,
    });
    expect(screen.getByText("Token copied")).toBeOnTheScreen();

    // 5a. Leaving the screen (navigation blur) drops the one-time token from memory.
    expect(blurHandler).toBeDefined();
    await act(async () => {
      blurHandler?.();
    });
    expect(screen.queryByTestId("new-token-banner")).toBeNull();
    expect(screen.queryByText(SAMPLE_RAW_TOKEN)).toBeNull();

    stopWatch();
  });

  it("refreshes the list when create fails with an unknown outcome, and shows safe errors for 404/429", async () => {
    let creates = 0;
    let listCalls = 0;
    const api = fakeApi({
      "GET /mcp-tokens": () => {
        listCalls += 1;
        return listCalls === 1 ? [] : [token({ name: "Minted Anyway" })];
      },
      "POST /mcp-tokens": () => {
        creates += 1;
        if (creates === 1) {
          fail("server", 504);
        }
        fail("client", 429);
      },
    });
    const { ui } = renderScreen(api);
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());

    const user = userEvent.setup();
    await user.press(screen.getByTestId("generate-token-trigger"));
    await user.press(screen.getByTestId("confirm-generate-token"));

    await waitFor(() => expect(screen.getByTestId("mcp-token-error")).toBeOnTheScreen());
    expect(screen.getByTestId("mcp-token-error")).toHaveTextContent(
      "The token could not be created. Try again in a moment.",
    );
    await waitFor(() => expect(screen.getByText("Minted Anyway")).toBeOnTheScreen());
    expect(listCalls).toBe(2);

    // A 429 refusal does not re-read the list and shows the fixed rate-limit copy.
    await user.press(screen.getByTestId("confirm-generate-token"));
    await waitFor(() =>
      expect(screen.getByTestId("mcp-token-error")).toHaveTextContent(
        "Too many tokens created recently. Try again later.",
      ),
    );
    expect(listCalls).toBe(2);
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
    await waitFor(() => expect(screen.getByTestId("copy-context-pack-btn")).toBeOnTheScreen());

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
      expect(screen.getByTestId("mcp-token-error")).toHaveTextContent(
        "The summary could not be loaded. Try again in a moment.",
      ),
    );
  });

  it("puts What AI can use first, and holds back Create token and the summary until a set is shared", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => ({
        ...SHARING,
        dataSets: [],
        version: 0,
        updatedAt: null,
      }),
      "PUT /ai-data-access": () => SHARING,
    });
    const { ui } = renderScreen(api);
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("token-needs-data")).toBeOnTheScreen());
    expect(screen.getByRole("header", { name: "What AI can use" })).toBeOnTheScreen();
    expect(screen.queryByTestId("generate-token-trigger")).toBeNull();
    expect(
      screen.getByText("Turn on at least one item in What AI can use before you create a token."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("go-to-data-access")).toBeOnTheScreen();
    expect(
      screen.getByText("Turn on at least one item in What AI can use before you export a summary."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("copy-context-pack-btn").props.accessibilityState?.disabled).toBe(
      true,
    );
    // Names and details are off, so the summary offers no switch: it is always hidden.
    expect(screen.queryByTestId("mcp-anonymize-toggle")).toBeNull();

    const user = userEvent.setup();
    await user.press(screen.getByRole("switch", { name: /^Budget/ }));
    await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());
    expect(api.calls.find((c) => c.method === "PUT")).toEqual({
      method: "PUT",
      path: "/ai-data-access",
      body: { dataSets: ["budget"], showPersonalDetails: false, version: 0 },
    });
    expect(screen.getByText("Saved")).toBeOnTheScreen();
    expect(screen.queryByTestId("export-needs-data")).toBeNull();
  });

  it("shows the server's refusal when a create finds nothing shared", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () => fail("client", 409, "ai_data_access_required"),
    });
    const { ui } = renderScreen(api);
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());
    const user = userEvent.setup();
    await user.press(screen.getByTestId("generate-token-trigger"));
    await user.press(screen.getByTestId("confirm-generate-token"));
    await waitFor(() =>
      expect(screen.getByTestId("mcp-token-error")).toHaveTextContent(
        "Turn on at least one item in What AI can use before you create a token.",
      ),
    );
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
    expect(screen.queryByTestId("generate-token-trigger")).toBeNull();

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

    await waitFor(() => expect(screen.getByTestId("token-creation-unavailable")).toBeOnTheScreen());
    expect(screen.getByTestId("copy-context-pack-btn")).toBeOnTheScreen();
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
    expect(screen.queryByTestId("generate-token-trigger")).toBeNull();
    expect(screen.queryByTestId("ai-connection-facts")).toBeNull();
  });

  it("hides the decorative fact bullets from screen readers", async () => {
    const api = fakeApi({ "GET /mcp-tokens": () => [] });
    await render(renderScreen(api).ui);
    await waitFor(() => expect(screen.getByTestId("ai-connection-facts")).toBeOnTheScreen());
    const bullets = screen.getAllByTestId("ai-connection-fact-bullet", {
      includeHiddenElements: true,
    });
    expect(bullets).toHaveLength(4);
    for (const bullet of bullets) {
      expect(bullet.props.accessibilityElementsHidden).toBe(true);
      expect(bullet.props.importantForAccessibility).toBe("no-hide-descendants");
    }
    expect(screen.queryByText("•")).toBeNull();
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

  it("drops a token that arrives after the person left the screen, and lists it as Active", async () => {
    let answer: ((value: CreatedMcpToken) => void) | undefined;
    let blurHandler: (() => void) | undefined;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () =>
        new Promise<CreatedMcpToken>((resolve) => {
          answer = resolve;
        }),
    });
    const { ui } = renderScreen(api, {
      subscribeBlur: (cb) => {
        blurHandler = cb;
        return () => {
          blurHandler = undefined;
        };
      },
    });
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());
    const user = userEvent.setup();
    await user.press(screen.getByTestId("generate-token-trigger"));
    await user.press(screen.getByTestId("confirm-generate-token"));
    await waitFor(() => expect(answer).toBeDefined());

    await act(async () => blurHandler?.());
    await act(async () => answer?.(createdToken()));

    await waitFor(() => expect(screen.getByText("ChatGPT Action")).toBeOnTheScreen());
    expect(screen.getByText("Active")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-token-banner")).toBeNull();
    expect(screen.queryByText(SAMPLE_RAW_TOKEN)).toBeNull();
  });

  it("drops the token on a real navigation blur and on unmount", async () => {
    // It creates two tokens: as the server does, each gets an id of its own.
    let created = 0;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () => {
        created += 1;
        return createdToken({
          id: `00000000-0000-4000-8000-${String(719 + created).padStart(12, "0")}`,
        });
      },
    });
    routed = { api, queryClient: testQueryClient() };
    const router = await renderRouter(
      {
        _layout: StackLayout,
        index: RoutedConnectAi,
        "check-in": () => null,
      },
      { initialUrl: "/" },
    );
    // Blur through NavigationContext: the screen stays mounted under the pushed one.
    await createOnce();
    await act(async () => appRouter.push("/check-in"));
    expect(router.getPathname()).toBe("/check-in");
    expect(screen.queryByTestId("new-token-banner")).toBeNull();
    expect(screen.queryByText(SAMPLE_RAW_TOKEN)).toBeNull();
    await act(async () => appRouter.back());
    expect(await screen.findByTestId("generate-token-trigger")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-token-banner")).toBeNull();

    // Unmount: replacing the screen takes it out of the tree, token and all.
    await createOnce();
    await act(async () => appRouter.replace("/check-in"));
    expect(screen.queryByTestId("connect-ai")).toBeNull();
    expect(screen.queryByText(SAMPLE_RAW_TOKEN)).toBeNull();
  });
});

type Measured = (x: number, y: number, width: number, height: number) => void;
const isMeasured = (value: unknown): value is Measured => typeof value === "function";

describe("the new token's banner", () => {
  it.each([
    { motion: "allowed", reduce: false },
    { motion: "reduced on the phone", reduce: true },
  ])("comes to the top once for each new token, with motion $motion", async ({ reduce }) => {
    const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
    reduceMotion.mockResolvedValue(reduce);
    const content = { name: "content" };
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    const inner = jest
      .spyOn(ScrollView.prototype, "getInnerViewRef")
      .mockImplementation(() => content);
    const measureLayout = jest
      .spyOn(View.prototype, "measureLayout")
      .mockImplementation((...args) => {
        const done = args[1];
        if (isMeasured(done)) {
          done(0, 900, 300, 200);
        }
      });
    try {
      const raw = ["a", "b"].map((letter) => `flump_pat_${letter.repeat(32)}`);
      const api = fakeApi({
        "GET /mcp-tokens": () => [token()],
        "POST /mcp-tokens": () => createdToken({ rawToken: raw.shift() ?? "" }),
      });
      const { ui } = renderScreen(api, { queryClient: testQueryClient() });
      await render(ui);
      await screen.findByTestId("generate-token-trigger");
      expect(scrollTo).not.toHaveBeenCalled();

      await createOnce();
      // 900 down the page, less the 16 points of space kept above it.
      const toBanner = [{ y: 884, animated: !reduce }];
      expect(scrollTo.mock.calls).toEqual([toBanner]);
      expect(measureLayout.mock.calls.map((args) => args[0])).toEqual([content]);

      // Drawn again (the Copied words), the page stays where the person has it.
      await userEvent.setup().press(screen.getByTestId("new-token-banner-copy"));
      expect(await screen.findByText("Token copied")).toBeOnTheScreen();
      expect(scrollTo).toHaveBeenCalledTimes(1);

      // A second token made while the first one's banner is up is brought to the top too.
      await createOnce();
      await waitFor(() =>
        expect(screen.getByTestId("new-token-banner-value")).toHaveTextContent(
          `flump_pat_${"b".repeat(32)}`,
        ),
      );
      expect(scrollTo.mock.calls).toEqual([toBanner, toBanner]);
    } finally {
      reduceMotion.mockResolvedValue(false);
      scrollTo.mockRestore();
      inner.mockRestore();
      measureLayout.mockRestore();
    }
  });
});

describe("screen capture guard for one-time token (S18 ruling 5)", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("holds oneTimeToken while a newly created raw token is on screen and releases on blur or unmount", async () => {
    const prevent = jest.fn(async () => {});
    const allow = jest.fn(async () => {});
    const guard = createScreenCaptureGuard({ prevent, allow });
    let blurHandler: (() => void) | undefined;

    let creates = 0;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () => {
        creates += 1;
        return createdToken({
          id: `00000000-0000-4000-8000-${String(718 + creates).padStart(12, "0")}`,
        });
      },
    });
    const { ui } = renderScreen(api, {
      subscribeBlur: (cb) => {
        blurHandler = cb;
        return () => {
          blurHandler = undefined;
        };
      },
    });
    const view = await render(
      <SessionProvider app={fakeApp({ status: "signedIn" }, { screenCaptureGuard: guard }).app}>
        {ui}
      </SessionProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("generate-token-trigger")).toBeOnTheScreen());
    expect(guard.held()).toEqual(new Set());
    expect(prevent).not.toHaveBeenCalled();

    await createOnce();
    expect(guard.held()).toEqual(new Set(["oneTimeToken"]));
    expect(prevent).toHaveBeenCalledTimes(1);

    await act(async () => {
      blurHandler?.();
    });
    expect(screen.queryByTestId("new-token-banner")).toBeNull();
    expect(guard.held()).toEqual(new Set());
    expect(allow).toHaveBeenCalledTimes(1);

    await createOnce();
    expect(guard.held()).toEqual(new Set(["oneTimeToken"]));
    expect(prevent).toHaveBeenCalledTimes(2);

    await act(async () => {
      await view.unmount();
    });
    expect(guard.held()).toEqual(new Set());
    expect(allow).toHaveBeenCalledTimes(2);
  });

  it("holds oneTimeToken before any passive effect of the commit that shows the token", async () => {
    const guard = createScreenCaptureGuard({
      prevent: async () => {},
      allow: async () => {},
    });
    const passiveRunsAtHold: Array<number> = [];
    const hold = guard.hold.bind(guard);
    guard.hold = (reason) => {
      passiveRunsAtHold.push(mockBannerPassive.runs);
      hold(reason);
    };
    mockBannerPassive.runs = 0;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () => createdToken(),
    });
    const { ui } = renderScreen(api);
    await render(
      <SessionProvider app={fakeApp({ status: "signedIn" }, { screenCaptureGuard: guard }).app}>
        {ui}
      </SessionProvider>,
    );
    await createOnce();
    expect(passiveRunsAtHold).toEqual([0]);
    expect(mockBannerPassive.runs).toBeGreaterThan(0);
  });

  it("keeps the token on screen and holds oneTimeToken across background and active app states", async () => {
    const appStateListeners: Array<(next: AppStateStatus) => void> = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateListeners.push(handler);
      return { remove: () => undefined };
    });

    const prevent = jest.fn(async () => {});
    const allow = jest.fn(async () => {});
    const guard = createScreenCaptureGuard({ prevent, allow });
    let creates = 0;
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "POST /mcp-tokens": () => {
        creates += 1;
        return createdToken({
          id: `00000000-0000-4000-8000-${String(718 + creates).padStart(12, "0")}`,
        });
      },
    });
    const { ui } = renderScreen(api);
    await render(
      <SessionProvider app={fakeApp({ status: "signedIn" }, { screenCaptureGuard: guard }).app}>
        {ui}
      </SessionProvider>,
    );

    await createOnce();
    expect(screen.getByTestId("new-token-banner-value")).toHaveTextContent(SAMPLE_RAW_TOKEN);
    expect(guard.held()).toEqual(new Set(["oneTimeToken"]));
    expect(prevent).toHaveBeenCalledTimes(1);

    for (const next of ["inactive", "background", "active"] as const) {
      await act(async () => {
        for (const listener of appStateListeners) {
          listener(next);
        }
      });
    }

    expect(screen.getByTestId("new-token-banner")).toBeOnTheScreen();
    expect(screen.getByTestId("new-token-banner-value")).toHaveTextContent(SAMPLE_RAW_TOKEN);
    expect(guard.held()).toEqual(new Set(["oneTimeToken"]));
    expect(allow).not.toHaveBeenCalled();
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

  it("offers Imports when an approved app may propose changes", async () => {
    const api = fakeApi({
      "GET /mcp-tokens": () => [],
      "GET /ai-data-access": () => SHARING,
      "GET /mcp-connections": () =>
        fakePage(
          [
            app({
              status: "approved",
              approvedAt: "2026-12-21T10:00:00.000Z",
              allowProposals: true,
            }),
          ],
          null,
        ),
    });
    const { ui } = renderScreen(api);
    await render(ui);

    await waitFor(() => expect(screen.getByTestId("connect-ai-imports")).toBeOnTheScreen());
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
