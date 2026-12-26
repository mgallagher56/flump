import { AI_DATA_SETS, FEATURE_KEYS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { AI_SET_UP, aiSetUpMessage } from "@flump/copy/aiSetUp";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { PLAN_ACTION } from "@flump/copy/plan";
import type { ImportBatch } from "@flump/finance-engine/imports";
import {
  COMMITTED_BATCH,
  DISCARDED_BATCH,
  EXISTING_ACCOUNTS,
  PREVIEW,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Alert, AppState, BackHandler, Dimensions, Linking } from "react-native";
import type { AppStateStatus } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { onTheWire } from "../../data/importsTestData";
import type { McpConnection } from "../../data/mcpConnections";
import { queryKeys } from "../../data/queryKeys";
import { focusScreenReader } from "../../device/focusScreenReader";
import { CHECK_EVERY_MS } from "../../features/ai-set-up/useCheckWhileInFront";
import { plusPurchases } from "../../features/plus/plusPurchases";
import { savedFrom } from "../../testing/bodies";
import { AiSetUp } from "./AiSetUp";
import type { AiSetUpProps } from "./AiSetUp";

jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));
jest.mock("../../features/plus/plusPurchases", () => ({
  ...jest.requireActual<object>("../../features/plus/plusPurchases"),
  plusPurchases: {
    isAvailable: jest.fn(() => true),
    signIn: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
    getPackages: jest.fn(async () => [
      { identifier: "m", packageType: "MONTHLY", product: { priceString: "£4.99" } },
      { identifier: "a", packageType: "ANNUAL", product: { priceString: "£44.99" } },
    ]),
    purchase: jest.fn(async () => ({ kind: "pending" })),
    restorePurchases: jest.fn(async () => true),
  },
}));
jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));
jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

const store = jest.mocked(plusPurchases);
const ADDRESS = "https://api.test.invalid/mcp";
const APP_ID = "00000000-0000-4000-8000-000000000821";
const OTHER_ID = "00000000-0000-4000-8000-000000000822";
const OLD_ID = "00000000-0000-4000-8000-000000000823";
const BATCH = STAGED_BATCH.batchId;
const NOW = new Date("2026-11-17T10:00:00.000Z");

const connection = (status: McpConnection["status"], over: Partial<McpConnection> = {}) => ({
  id: APP_ID,
  clientId: "https://claude.example/client.json",
  clientName: "Claude",
  status,
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-11-17T09:00:00.000Z",
  approvedAt: null,
  revokedAt: null,
  updatedAt: "2026-11-17T09:00:00.000Z",
  ...over,
});

const PROFILE = {
  onboardingCompleted: false,
  updatedAt: "2026-11-01T10:00:00.000Z",
  introsSeen: ["tour"],
  country: "GB",
};

interface World {
  plus: boolean;
  dataSets: Array<AiDataSet>;
  showsDetails: boolean;
  apps: Array<McpConnection>;
  imports: Array<ImportBatch>;
  profile: typeof PROFILE & Readonly<Record<string, string | number | boolean | Array<string>>>;
}

function backend(over: Partial<World> = {}, routes: Record<string, FakeRoute> = {}) {
  const world: World = {
    plus: true,
    dataSets: [],
    showsDetails: false,
    apps: [],
    imports: [],
    profile: PROFILE,
    ...over,
  };
  const access = () => ({
    dataSets: world.dataSets,
    showPersonalDetails: world.showsDetails,
    version: 0,
    updatedAt: null,
  });
  let version = 1;
  const api = fakeApi({
    "GET /user-profile": () => world.profile,
    "PATCH /user-profile": (body) => {
      version += 1;
      world.profile = savedFrom(world.profile, body, {
        updatedAt: `2026-11-17T10:00:0${version}.000Z`,
      });
      return world.profile;
    },
    "GET /features": () => ({ features: FEATURE_KEYS }),
    "GET /me/entitlements": () => ({
      plus: world.plus,
      until: null,
      source: world.plus ? "app_store" : null,
      shared: false,
    }),
    "GET /ai-data-access": access,
    "PUT /ai-data-access": (body) => {
      world.dataSets = savedFrom(access(), body).dataSets;
      return access();
    },
    "GET /mcp-connections": () => world.apps,
    [`POST /mcp-connections/${APP_ID}/approve`]: () => {
      world.apps = [connection("approved", { approvedAt: "2026-11-17T10:00:00.000Z" })];
      return world.apps[0];
    },
    [`POST /mcp-connections/${OTHER_ID}/approve`]: () => connection("approved", { id: OTHER_ID }),
    [`DELETE /mcp-connections/${APP_ID}`]: () => {
      world.apps = [];
      return { success: true };
    },
    "GET /imports": () => world.imports.map(onTheWire),
    [`GET /imports/${BATCH}`]: () => onTheWire(world.imports[0] ?? STAGED_BATCH),
    [`POST /imports/${BATCH}/preview`]: () => PREVIEW,
    [`POST /imports/${BATCH}/commit`]: () => {
      world.imports = [COMMITTED_BATCH];
      world.profile = { ...world.profile, onboardingCompleted: true };
      return onTheWire(COMMITTED_BATCH);
    },
    [`POST /imports/${BATCH}/discard`]: () => {
      world.imports = [DISCARDED_BATCH];
      return onTheWire(DISCARDED_BATCH);
    },
    "GET /accounts": () =>
      world.imports.some((batch) => batch.status === "staged") ? EXISTING_ACCOUNTS : [],
    "GET /budget-entries": () => [],
    "POST /budget-entries": (body) =>
      savedFrom({ id: "00000000-0000-4000-8000-000000000002" }, body),
    ...routes,
  });
  return { api, world };
}

const settle = (ms = 800) => act(async () => jest.advanceTimersByTimeAsync(ms));
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const next = () => press("ai-set-up-next");
const pick = async (name: RegExp) => {
  await fireEvent.press(screen.getByRole("radio", { name }));
  await settle();
};
const title = (words: string) =>
  expect(screen.getByRole("header", { name: words })).toBeOnTheScreen();

async function open(world: ReturnType<typeof backend>, over: Partial<AiSetUpProps> = {}) {
  const copy = jest.fn(async () => true);
  const props: AiSetUpProps = {
    setUpDone: false,
    profile: world.world.profile,
    features: FEATURE_KEYS,
    address: ADDRESS,
    offline: false,
    marketingOrigin: "https://m.test.invalid",
    clipboard: { copy },
    onStart: jest.fn(),
    onQuestions: jest.fn(),
    onFinished: jest.fn(),
    onLeave: jest.fn(),
    onRetry: jest.fn(),
    onSignOut: jest.fn(),
    onOpenImports: jest.fn(),
    onOpenHistory: jest.fn(),
    ...over,
  };
  const { ui, queryClient } = withApi(<AiSetUp {...props} />, world.api.client);
  queryClient.setQueryData(queryKeys.userProfile(), world.world.profile);
  await render(ui);
  await settle();
  const set = async (patch: Partial<AiSetUpProps>) => {
    await screen.rerender(
      withApi(<AiSetUp {...props} {...patch} />, world.api.client, queryClient).ui,
    );
    await settle();
  };
  return { props, copy, set, queryClient };
}

const reads = ({ api }: ReturnType<typeof backend>, path: string) =>
  api.calls.filter((call) => call.method === "GET" && call.path === path).length;
const writes = ({ api }: ReturnType<typeof backend>, path: string) =>
  api.calls.filter((call) => call.method !== "GET" && call.path === path);

const appStates = new Set<(state: AppStateStatus) => void>();
const comeBack = async () => {
  await act(async () => {
    for (const listener of appStates) {
      listener("active");
    }
  });
  await settle();
};

const pastBefore = async () => {
  await pick(/^Claude/);
  await next();
  await next();
};

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  appStates.clear();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    appStates.add(listener);
    return { remove: () => appStates.delete(listener) };
  });
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("AiSetUp, before anything is agreed", () => {
  it("picks nothing for the person, and goes on only once an app is picked", async () => {
    await open(backend());
    title(AI_SET_UP.app.title);
    expect(screen.getByTestId("ai-set-up-next")).toBeDisabled();
    expect(screen.getByTestId("ai-set-up-next")).toHaveProp(
      "accessibilityHint",
      AI_SET_UP.app.pickOne,
    );
    await pick(/^Claude/);
    await next();
    title(AI_SET_UP.before.title);
    expect(screen.getByText(/Your file goes to Anthropic, who make Claude\./)).toBeOnTheScreen();
  });

  it("shows someone with Plus and a connected app the same page before the rest", async () => {
    const world = backend({ dataSets: ["accounts"], apps: [connection("approved")] });
    await open(world);
    title(AI_SET_UP.app.title);
    expect(reads(world, "/mcp-connections")).toBe(0);
    await pick(/^Claude/);
    await next();
    expect(screen.getByText(AI_SET_UP.before.hasPlus)).toBeOnTheScreen();
    await next();
    title(AI_SET_UP.send.title("Claude"));
  });

  it("leaves for the questions, and never offers them later", async () => {
    const { props } = await open(backend());
    await press("ai-set-up-none");
    expect(props.onQuestions).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await open(backend(), { setUpDone: true, onQuestions: undefined });
    expect(screen.queryByTestId("ai-set-up-none")).toBeNull();
  });

  it("a second tap never agrees to the page that has just come", async () => {
    await open(backend());
    await pick(/^Claude/);
    await fireEvent.press(screen.getByTestId("ai-set-up-next"));
    await fireEvent.press(screen.getByTestId("ai-set-up-next"));
    await settle();
    title(AI_SET_UP.before.title);
  });
});

const toPlans = async (world = backend({ plus: false })) => {
  const shown = await open(world);
  await pick(/^Claude/);
  await next();
  return { world, ...shown };
};

describe("AiSetUp, paying", () => {
  it("reads nothing from the store and shows no price until the plans are asked for", async () => {
    await toPlans();
    expect(store.getPackages).not.toHaveBeenCalled();
    expect(screen.queryByText(/£/)).toBeNull();
    await next();
    expect(store.getPackages).toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: /£4\.99/ })).toBeChecked();
    expect(screen.getByRole("button", { name: AI_SET_UP.before.buy })).toBeEnabled();
  });

  it("buys the plan picked, waits for Plus, then goes on by itself", async () => {
    const { world } = await toPlans();
    await next();
    await pick(/£44\.99/);
    await next();
    expect(store.purchase).toHaveBeenCalledWith(expect.objectContaining({ identifier: "a" }));
    expect(screen.getByTestId("plus-plans-notice")).toBeOnTheScreen();
    title(AI_SET_UP.before.title);
    world.world.plus = true;
    await settle(CHECK_EVERY_MS + 1000);
    title(AI_SET_UP.data.title);
  });

  it("never offers the plans again after paying, on leaving the page and coming back", async () => {
    store.purchase.mockResolvedValueOnce({ kind: "purchased" });
    const { world } = await toPlans();
    await next();
    await next();
    await press("ai-set-up-back");
    title(AI_SET_UP.app.title);
    await next();
    expect(screen.getByText(AI_SET_UP.before.confirming)).toBeOnTheScreen();
    expect(screen.queryByRole("radio")).toBeNull();
    const before = reads(world, "/me/entitlements");
    await fireEvent.press(screen.getByRole("button", { name: AI_SET_UP.before.checkAgain }));
    await settle();
    expect(reads(world, "/me/entitlements")).toBeGreaterThan(before);
    expect(store.purchase).toHaveBeenCalledTimes(1);
    await press("plus-plans-restore");
    expect(screen.getByText(AI_SET_UP.before.confirming)).toBeOnTheScreen();
    world.world.plus = true;
    await settle(CHECK_EVERY_MS);
    expect(screen.getByText(AI_SET_UP.before.hasPlus)).toBeOnTheScreen();
  });

  it("offers the plans again when the store finds no purchase for a payment left waiting", async () => {
    await toPlans();
    await next();
    await next();
    expect(screen.getByText(PLAN_ACTION.pending)).toBeOnTheScreen();
    store.restorePurchases.mockResolvedValueOnce(false);
    await press("plus-plans-restore");
    expect(screen.queryByRole("radio")).toBeNull();
    await press("plus-plans-restore");
    expect(screen.getByRole("radio", { name: /£4\.99/ })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: AI_SET_UP.before.buy })).toBeEnabled();
  });

  it("stays put, saying so, when the store refuses", async () => {
    store.purchase.mockResolvedValueOnce({ kind: "failed" });
    await toPlans();
    await next();
    await next();
    expect(screen.getByTestId("plus-plans-problem")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: AI_SET_UP.before.buy })).toBeEnabled();
  });
});

describe("AiSetUp, the steps", () => {
  it("saves only what is ticked, with nothing ticked to start", async () => {
    const world = backend();
    await open(world);
    await pastBefore();
    title(AI_SET_UP.data.title);
    expect(screen.queryByRole("checkbox", { checked: true })).toBeNull();
    expect(screen.getByTestId("ai-set-up-next")).toBeDisabled();
    await press("ai-data-budget");
    await next();
    expect(writes(world, "/ai-data-access")[0]?.body).toEqual({
      dataSets: ["budget"],
      showPersonalDetails: false,
      version: 0,
    });
    title(AI_SET_UP.connect.title("Claude"));
  });

  it("keeps what was ticked when the save fails", async () => {
    const world = backend({}, { "PUT /ai-data-access": () => fail("server", 500) });
    await open(world);
    await pastBefore();
    await press("ai-data-budget");
    await next();
    expect(screen.getByTestId("ai-set-up-data-error")).toBeOnTheScreen();
    expect(screen.getByTestId("ai-data-budget")).toBeChecked();
  });

  it("offers signing in again when what was ticked is refused for an old sign-in", async () => {
    const world = backend(
      {},
      { "PUT /ai-data-access": () => fail("client", 403, "recent_login_required") },
    );
    await open(world);
    await pastBefore();
    await press("ai-data-budget");
    await next();
    expect(screen.getByTestId("ai-set-up-data-error")).toHaveTextContent(RECENT_LOGIN);
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeOnTheScreen();
    expect(screen.getByTestId("ai-data-budget")).toBeChecked();
  });

  it("offers signing in again when an approval is refused for an old sign-in", async () => {
    let oldSignIn = true;
    const world = backend(
      { dataSets: ["accounts"], apps: [connection("pending")] },
      {
        [`POST /mcp-connections/${APP_ID}/approve`]: () =>
          oldSignIn ? fail("client", 403, "recent_login_required") : fail("server", 500),
      },
    );
    await open(world);
    await pastBefore();
    await press("approve-app-approve");
    expect(screen.getByTestId("approve-app-error")).toHaveTextContent(RECENT_LOGIN);
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeOnTheScreen();
    oldSignIn = false;
    await press("approve-app-approve");
    expect(screen.getByTestId("approve-app-error")).toHaveTextContent(AI_SET_UP.approve.failed);
    expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  });

  it("copies the address, opens the app, and checks for it every five seconds", async () => {
    const world = backend({ dataSets: ["accounts"] });
    const { copy } = await open(world);
    await pastBefore();
    await press("ai-steps-copy");
    expect(copy).toHaveBeenCalledWith(ADDRESS);
    expect(screen.getByTestId("ai-set-up-toast")).toHaveTextContent(AI_SET_UP.connect.copied);
    await next();
    expect(Linking.openURL).toHaveBeenCalledWith("https://claude.ai");
    const before = reads(world, "/mcp-connections");
    await settle(CHECK_EVERY_MS);
    expect(reads(world, "/mcp-connections")).toBe(before + 1);
    await screen.unmount();
    await settle(CHECK_EVERY_MS * 3);
    expect(reads(world, "/mcp-connections")).toBe(before + 1);
  });

  it("asks before an app is approved, and only a press approves it", async () => {
    const world = backend({ dataSets: ["accounts"] });
    await open(world);
    await pastBefore();
    world.world.apps = [connection("pending")];
    await settle(CHECK_EVERY_MS);
    expect(screen.getByText("Approve Claude?")).toBeOnTheScreen();
    await settle(CHECK_EVERY_MS * 2);
    expect(writes(world, `/mcp-connections/${APP_ID}/approve`)).toHaveLength(0);
    await press("approve-app-approve");
    expect(writes(world, `/mcp-connections/${APP_ID}/approve`)).toHaveLength(1);
    title(AI_SET_UP.send.title("Claude"));
  });

  it("keeps to the sign-in that was opened, and shows another only on a press", async () => {
    const world = backend({ dataSets: ["accounts"], showsDetails: true });
    await open(world);
    await pastBefore();
    expect(screen.getByTestId("ai-set-up-waiting")).toBeOnTheScreen();
    const first = connection("pending", { createdAt: "2026-11-15T09:00:00.000Z" });
    world.world.apps = [first];
    await settle(CHECK_EVERY_MS);
    expect(screen.queryByTestId("ai-set-up-waiting")).toBeNull();
    expect(screen.getByText("Signed in on 15 Nov 2026.")).toBeOnTheScreen();
    expect(screen.getByText(/It will also see names and details\./)).toBeOnTheScreen();
    expect(screen.queryByText(AI_SET_UP.approve.several)).toBeNull();
    expect(screen.queryByText(AI_SET_UP.approve.disconnectsAll("Claude"))).toBeNull();

    const other = { id: OTHER_ID, clientId: "https://other.example/c.json", clientName: "Other" };
    world.world.apps = [connection("pending", other), first];
    await comeBack();
    expect(screen.getByText("Approve Claude?")).toBeOnTheScreen();
    expect(screen.getByText(AI_SET_UP.approve.several)).toBeOnTheScreen();

    world.world.apps = [connection("pending", other)];
    await comeBack();
    expect(screen.queryByText(/^Approve .*\?$/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: AI_SET_UP.approve.look }));
    await settle();
    expect(screen.getByText("Approve Other?")).toBeOnTheScreen();
    await press("approve-app-approve");
    expect(writes(world, `/mcp-connections/${APP_ID}/approve`)).toHaveLength(0);
    expect(writes(world, `/mcp-connections/${OTHER_ID}/approve`)).toHaveLength(1);
  });

  it.each([
    ["the same app", {}, true],
    ["another app", { clientId: "https://other.example/c.json" }, false],
  ])("says what Not me ends when %s was approved before", async (_which, over, said) => {
    const approved = connection("approved", { id: OLD_ID, ...over });
    const world = backend({ dataSets: ["accounts"], apps: [approved] });
    await open(world);
    await pastBefore();
    await press("ai-set-up-back");
    world.world.apps = [connection("pending"), approved];
    await settle(CHECK_EVERY_MS);
    expect(screen.getByText("Approve Claude?")).toBeOnTheScreen();
    expect(screen.queryAllByText(AI_SET_UP.approve.disconnectsAll("Claude"))).toHaveLength(
      said ? 1 : 0,
    );
  });

  it("stops saying it waits once an app is approved", async () => {
    await open(backend({ dataSets: ["accounts"], apps: [connection("approved")] }));
    await pastBefore();
    await press("ai-set-up-back");
    title(AI_SET_UP.connect.title("Claude"));
    expect(screen.queryByTestId("ai-set-up-waiting")).toBeNull();
  });

  it("says a terminal command was copied, not an address", async () => {
    await open(backend({ dataSets: ["accounts"] }));
    await pick(/Codex/);
    await next();
    await next();
    const [command] = screen.getAllByRole("button", { name: "Copy" });
    await fireEvent.press(command ?? screen.getByTestId("missing"));
    await settle();
    expect(screen.getByTestId("ai-set-up-toast")).toHaveTextContent("Copied");
  });

  it("disconnects an app the person does not know", async () => {
    const world = backend({ dataSets: ["accounts"], apps: [connection("pending")] });
    await open(world);
    await pastBefore();
    await press("approve-app-refuse");
    expect(writes(world, `/mcp-connections/${APP_ID}`)).toHaveLength(1);
    expect(screen.queryByText("Approve Claude?")).toBeNull();
    title(AI_SET_UP.connect.title("Claude"));
  });

  it("copies the message, opens the app, and moves on when figures come in", async () => {
    const world = backend({ dataSets: ["accounts"], apps: [connection("approved")] });
    const { copy } = await open(world);
    await pastBefore();
    await next();
    expect(copy).toHaveBeenCalledWith(aiSetUpMessage());
    expect(Linking.openURL).toHaveBeenCalledWith("https://claude.ai");
    world.world.imports = [{ ...STAGED_BATCH, stillArriving: true }];
    await settle(CHECK_EVERY_MS);
    title(AI_SET_UP.arriving.title);
    expect(screen.getByRole("button", { name: AI_SET_UP.arriving.check })).toBeDisabled();
  });

  it("does not open the app when the message was not copied", async () => {
    const world = backend({ dataSets: ["accounts"], apps: [connection("approved")] });
    await open(world, { clipboard: { copy: async () => false } });
    await pastBefore();
    await next();
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(screen.getByTestId("ai-set-up-toast")).toHaveTextContent(AI_SET_UP.connect.copyFailed);
  });

  it("goes back a page at a time, with the phone's Back too", async () => {
    const listeners = new Set<Parameters<typeof BackHandler.addEventListener>[1]>();
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => void listeners.delete(listener) };
    });
    const world = backend({ dataSets: ["accounts"], apps: [connection("approved")] });
    const { props } = await open(world);
    await pastBefore();
    await press("ai-set-up-back");
    title(AI_SET_UP.connect.title("Claude"));
    await act(async () => {
      [...listeners].at(-1)?.({ type: "hardwareBackPress", timeStamp: 0 });
    });
    await settle();
    title(AI_SET_UP.data.title);
    await press("ai-set-up-back");
    title(AI_SET_UP.before.title);
    await press("ai-set-up-back");
    title(AI_SET_UP.app.title);
    expect(screen.getByRole("radio", { name: /^Claude/ })).toBeChecked();
    await press("ai-set-up-back");
    expect(props.onStart).toHaveBeenCalledTimes(1);
  });
});

describe("AiSetUp, the figures", () => {
  it("turns the button on when the last part is in, says so, and waits for the press", async () => {
    const world = backend({ imports: [{ ...STAGED_BATCH, stillArriving: true }] });
    await open(world);
    title(AI_SET_UP.arriving.title);
    world.world.imports = [STAGED_BATCH];
    await settle(CHECK_EVERY_MS);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      `${AI_SET_UP.check.title}. ${AI_SET_UP.check.description}`,
    );
    expect(screen.queryByTestId("import-list")).toBeNull();
    const before = reads(world, "/imports");
    await settle(CHECK_EVERY_MS * 3);
    expect(reads(world, "/imports")).toBe(before);
    jest.mocked(focusScreenReader).mockClear();
    await next();
    expect(screen.getByTestId("import-list")).toBeOnTheScreen();
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
    expect(jest.mocked(focusScreenReader).mock.calls[0]?.[0]).not.toBeNull();
  });

  it("does not open the check by itself when a one-part import comes in on Send", async () => {
    const world = backend({ dataSets: ["accounts"], apps: [connection("approved")] });
    await open(world);
    await pastBefore();
    title(AI_SET_UP.send.title("Claude"));
    world.world.imports = [STAGED_BATCH];
    await settle(CHECK_EVERY_MS + 1000);
    expect(screen.getByTestId("ai-set-up-arriving")).toBeOnTheScreen();
    expect(screen.queryByTestId("import-list")).toBeNull();
    expect(screen.getByRole("button", { name: AI_SET_UP.arriving.check })).toBeEnabled();
    await next();
    expect(screen.getByTestId("import-list")).toBeOnTheScreen();
  });

  it("opens straight on the check when figures are waiting, before anything else", async () => {
    await open(backend({ plus: false, imports: [STAGED_BATCH] }));
    title(AI_SET_UP.check.title);
    expect(screen.queryByTestId("import-status")).toBeNull();
    expect(screen.getByLabelText(/Step 3 of 4/)).toBeOnTheScreen();
  });

  it("saves, asks only for what the file left out, and finishes", async () => {
    const world = backend({ imports: [STAGED_BATCH] });
    const { props } = await open(world);
    await fireEvent.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await settle();
    title(AI_SET_UP.finish.title);
    expect(props.onFinished).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId("ai-set-up-pay"), "32000");
    await fireEvent.press(screen.getByRole("radio", { name: "England" }));
    await settle();
    await press("ai-set-up-finish");
    expect(props.onFinished).toHaveBeenCalledTimes(1);
    const saves = writes(world, "/user-profile").map((call) => call.body);
    expect(saves[0]).toMatchObject({ annualSalary: 32_000, taxRegion: "ENGLAND" });
    expect(saves[0]).not.toHaveProperty("birthYear");
    expect(saves.at(-1)).toEqual({ onboardingCompleted: true });
  });

  it("counts the saved tax region and student loan in the total", async () => {
    const profile = { ...PROFILE, birthYear: 1990, taxRegion: "SCOTLAND" };
    const saved = { ...profile, studentLoanPlans: ["PLAN_4"] };
    await open(backend({ imports: [COMMITTED_BATCH], profile: saved }));
    await fireEvent.changeText(screen.getByTestId("ai-set-up-pay"), "60000");
    await settle();
    // Income tax: 3,967 at 19% + 12,989 at 20% + 14,136 at 21% + 16,338 at 42% = 13,182.05.
    // National Insurance: 37,700 at 8% + 9,730 at 2% = 3,210.60. Plan 4: 9% of (60,000 - 33,795) = 2,358.
    // 60,000 - 18,750.65 = 41,249.35 a year, 3,437.45 a month, shown as 3,437.
    expect(screen.getByTestId("onboarding-total-figure")).toHaveTextContent("£3,437");
  });

  it("only says the figures are saved when there is nothing to ask", async () => {
    const profile = { ...PROFILE, birthYear: 1990, taxRegion: "ENGLAND", annualSalary: 41_000 };
    const { props } = await open(backend({ imports: [COMMITTED_BATCH], profile }));
    title(AI_SET_UP.finish.saved);
    expect(screen.getByText(AI_SET_UP.finish.nothingLeft)).toBeOnTheScreen();
    expect(screen.queryByText(/Skip any you like/)).toBeNull();
    expect(screen.queryByTestId("ai-set-up-skip")).toBeNull();
    expect(screen.getByText("4 monthly balances")).toBeOnTheScreen();
    await press("ai-set-up-finish");
    expect(props.onFinished).toHaveBeenCalledTimes(1);
  });

  it("goes Home after saving when set-up was already done", async () => {
    const { props } = await open(backend({ imports: [STAGED_BATCH] }), { setUpDone: true });
    expect(screen.getByLabelText(/Step 3 of 3/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await settle();
    expect(props.onFinished).toHaveBeenCalledTimes(1);
  });

  it("goes back to the message after figures are discarded", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.style === "destructive")?.onPress?.();
    });
    await open(
      backend({
        dataSets: ["accounts"],
        apps: [connection("approved")],
        imports: [STAGED_BATCH],
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: /^Discard/ }));
    await settle();
    expect(alert).toHaveBeenCalledTimes(1);
    title(AI_SET_UP.send.title("Claude"));
  });
});

describe("AiSetUp, leaving and failing", () => {
  it("saves that set-up was left, and stays when that fails", async () => {
    const world = backend();
    const { props } = await open(world);
    await press("ai-set-up-exit");
    expect(writes(world, "/user-profile")[0]?.body).toEqual({ introsSeen: ["tour", "setup"] });
    expect(props.onLeave).toHaveBeenCalledTimes(1);
    await screen.unmount();
    const failing = await open(backend({}, { "PATCH /user-profile": () => fail("server", 500) }));
    await press("ai-set-up-exit");
    expect(failing.props.onLeave).not.toHaveBeenCalled();
    expect(screen.getByTestId("ai-set-up-alert")).toBeOnTheScreen();
  });

  it("only closes when set-up was already done", async () => {
    const world = backend();
    const { props } = await open(world, { setUpDone: true });
    await fireEvent.press(screen.getByRole("button", { name: AI_SET_UP.close }));
    expect(props.onLeave).toHaveBeenCalledTimes(1);
    expect(writes(world, "/user-profile")).toHaveLength(0);
  });

  it("says so when it cannot see how far the person has got, and tries again", async () => {
    let down = true;
    await open(
      backend(
        {},
        {
          "GET /me/entitlements": () =>
            down ? fail("server", 500) : { plus: true, until: null, source: null, shared: false },
        },
      ),
    );
    await settle(10_000);
    expect(screen.getByText(AI_SET_UP.loadFailed)).toBeOnTheScreen();
    down = false;
    await press("ai-set-up-retry");
    title(AI_SET_UP.app.title);
  });

  it("keeps the page and stops checking when the connection drops", async () => {
    const world = backend({ dataSets: ["accounts"] });
    const { set } = await open(world);
    await pastBefore();
    await set({ offline: true });
    title(AI_SET_UP.connect.title("Claude"));
    expect(screen.getByTestId("ai-set-up-offline")).toBeOnTheScreen();
    const before = reads(world, "/mcp-connections");
    await settle(CHECK_EVERY_MS * 3);
    expect(reads(world, "/mcp-connections")).toBe(before);
  });

  it("offers every part of Flump there is", async () => {
    await open(backend());
    await pastBefore();
    expect(screen.getAllByRole("checkbox")).toHaveLength(AI_DATA_SETS.length);
  });
});
