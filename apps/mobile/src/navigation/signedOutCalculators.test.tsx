import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { selectPayPage } from "@flump/finance-engine/pay";
import { userEvent } from "@testing-library/react-native";
import { router as appRouter, Stack } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { Linking } from "react-native";
import SignedInLayout, { unstable_settings as signedInSettings } from "../../app/(app)/_layout";
import SignedOutLayout from "../../app/(signed-out)/_layout";
import SignedOutCalculatorRoute from "../../app/(signed-out)/tools/[slug]";
import SignedOutCalculatorsRoute from "../../app/(signed-out)/tools/index";
import type { Session } from "../auth/session";
import type { SessionState } from "../auth/sessionMachine";
import { SessionProvider } from "../auth/SessionProvider";
import type { AppSession } from "../auth/SessionProvider";
import { Text } from "../components/Text/Text";
import type { MotionPreferenceStore } from "../device/motionPreference";
import type { ThemePreference, ThemePreferenceStore } from "../device/themePreference";
import { stringProp } from "../testing/hostTree";
import { MotionProvider } from "../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { clearPayRiseHandOver, openPayRiseFromPay } from "./payRiseHandOver";
import { TOOL_ITEMS } from "./toolItems";

/**
 * Signed-out calculators (E12 S17, plan 9.10k): mounted outside `(app)` and `SessionGate` on the
 * real `(signed-out)` routes alongside the signed-in `(app)` layout. Verifies the SignIn entry,
 * all eleven tools with web's signed-out example starting values, ways back to SignIn, `flump://`
 * deep links still gating behind SignIn, zero network requests, zero writes to storage or
 * preferences, ignoring any in-memory Pay hand-over, and static import isolation.
 */
const NOW = new Date("2026-12-04T12:00:00Z");

const mockSetItemAsync = jest.fn<Promise<void>, [string, string, unknown?]>(async () => {});
const mockDeleteItemAsync = jest.fn<Promise<void>, [string, unknown?]>(async () => {});

jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItem: () => null,
  getItemAsync: async () => null,
  setItemAsync: (key: string, value: string, options?: unknown) =>
    mockSetItemAsync(key, value, options),
  deleteItemAsync: (key: string, options?: unknown) => mockDeleteItemAsync(key, options),
}));

function fakeSignedOutSession(): Session {
  const state: SessionState = { status: "signedOut", notice: null };
  return {
    getState: () => state,
    subscribe: () => () => undefined,
    restore: jest.fn(async () => {}),
    signInWithTokens: jest.fn(async () => {}),
    retry: jest.fn(async () => {}),
    reconnect: jest.fn(async () => {}),
    connectionLost: jest.fn(),
    isRestoredOffline: () => false,
    cacheOwner: async () => null,
    signIn: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    getAccessToken: () => null,
    refresh: jest.fn(async () => "ended" as const),
    reauthenticate: jest.fn(async () => "cancelled" as const),
    deletionPending: jest.fn(),
    accountDeleted: jest.fn(async () => {}),
    acknowledgeDeletion: jest.fn(),
  };
}

let currentApp: AppSession;
let themeWrite: jest.Mock<Promise<void>, [ThemePreference]>;
let motionWrite: jest.Mock<Promise<void>, [boolean]>;

function TestRoot() {
  const themeStore: ThemePreferenceStore = {
    read: () => "light",
    write: themeWrite,
  };
  const motionStore: MotionPreferenceStore = {
    read: () => false,
    write: motionWrite,
  };
  return (
    <ThemeProvider store={themeStore}>
      <MotionProvider store={motionStore}>
        <SessionProvider app={currentApp}>
          <Stack screenOptions={{ headerShown: false }} />
        </SessionProvider>
      </MotionProvider>
    </ThemeProvider>
  );
}

async function openApp(initialUrl = "/") {
  currentApp = {
    session: fakeSignedOutSession(),
    marketingOrigin: "https://site.test.invalid",
    webAppOrigin: "https://app.test.invalid",
  };
  return renderRouter(
    {
      _layout: TestRoot,
      "(app)/_layout": { default: SignedInLayout, unstable_settings: signedInSettings },
      "(app)/(tabs)/_layout": () => <Text>Signed-in tabs stand-in</Text>,
      "(app)/(tabs)/index": () => <Text>Home stand-in</Text>,
      "(app)/page/[key]": () => <Text>More page stand-in</Text>,
      "(app)/calculators/[slug]": () => <Text>Signed-in calculator stand-in</Text>,
      "(app)/accounts/[id]": () => <Text>Account detail stand-in</Text>,
      "(app)/+not-found": () => <Text>Not found stand-in</Text>,
      "(signed-out)/_layout": SignedOutLayout,
      "(signed-out)/tools/index": SignedOutCalculatorsRoute,
      "(signed-out)/tools/[slug]": SignedOutCalculatorRoute,
    },
    { initialUrl },
  );
}

function walkSourceFiles(dir: string): Array<string> {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return walkSourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** The app file a relative import names, or null for an asset or a file that is not there. */
function resolveImport(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  if (existsSync(base) && statSync(base).isFile()) {
    return base.endsWith(".ts") || base.endsWith(".tsx") ? base : null;
  }
  const found = [".ts", ".tsx", "/index.ts", "/index.tsx"].find((ext) => existsSync(base + ext));
  return found === undefined ? null : base + found;
}

const IMPORT_PATTERNS = [
  /^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gms,
  /^\s*import\s+"([^"]+)"/gm,
  /require\("([^"]+)"\)/g,
];

/** Every app file the given files reach through value imports (type-only imports are skipped). */
function importClosure(entries: ReadonlyArray<string>) {
  const seen = new Set<string>();
  const packages = new Map<string, Array<string>>();
  const pending = [...entries];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const pattern of IMPORT_PATTERNS) {
      for (const [, spec = ""] of source.matchAll(pattern)) {
        if (!spec.startsWith(".")) {
          packages.set(spec, [...(packages.get(spec) ?? []), file]);
          continue;
        }
        const next = resolveImport(file, spec);
        if (next !== null) {
          pending.push(next);
        }
      }
    }
  }
  return { files: Array.from(seen), packages };
}

describe("signed-out calculators (S17)", () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    clearPayRiseHandOver();
    jest.useFakeTimers({ now: NOW });
    themeWrite = jest.fn(async (_preference: ThemePreference) => {});
    motionWrite = jest.fn(async (_reduce: boolean) => {});
    mockSetItemAsync.mockClear();
    mockDeleteItemAsync.mockClear();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    fetchSpy = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "XMLHttpRequest");
    clearPayRiseHandOver();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("opens the signed-out calculators list from SignIn with all eleven tools and returns to SignIn", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const router = await openApp("/");

    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    expect(
      screen.getByText("No account needed. Nothing you type is saved or sent."),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Use calculators" }));
    expect(router.getPathname()).toBe("/tools");
    expect(
      screen.getByRole("header", { name: "UK money calculators, free during the beta" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Calculators for UK debt, mortgages, student loans and tax. No account needed.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("link").map((l) => stringProp(l, "testID"))).toEqual(
      TOOL_ITEMS.map((t) => `tool-list-${t.slug}`),
    );
    expect(
      screen.getByText("Sign in or create an account to save your own figures."),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    expect(router.getPathname()).toBe("/");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Create account" })).toBeOnTheScreen();
  });

  it("opens a tool from the list, supports Back, and Go to sign in returns to SignIn", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const router = await openApp("/");

    await user.press(screen.getByRole("button", { name: "Use calculators" }));
    await user.press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    expect(router.getPathname()).toBe("/tools/overdraft-cost-and-payoff-calculator");
    expect(
      screen.getByRole("header", { name: "Overdraft interest cost calculator" }),
    ).toBeOnTheScreen();
    // Web's example: £1,200 at 39.9% EAR = £478.80 -> £479.
    expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£479");

    await user.press(screen.getByTestId("header-back"));
    expect(router.getPathname()).toBe("/tools");

    await user.press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    expect(router.getPathname()).toBe("/tools/overdraft-cost-and-payoff-calculator");
    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    expect(router.getPathname()).toBe("/");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();

    // Header Back from /tools also returns cleanly to SignIn.
    await user.press(screen.getByRole("button", { name: "Use calculators" }));
    expect(router.getPathname()).toBe("/tools");
    await user.press(screen.getByTestId("header-back"));
    expect(router.getPathname()).toBe("/");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  });

  it("Go to sign in also works when /tools is opened cold", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const router = await openApp("/tools");
    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    expect(router.getPathname()).toBe("/");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  });

  it("every way back keeps a pending flump:// link that sign-in was showing over", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const router = await openApp("/accounts/some-id");
    const open = async () => {
      await user.press(screen.getByRole("button", { name: "Use calculators" }));
      expect(router.getPathname()).toBe("/tools");
    };
    const backAtLink = () => {
      expect(router.getPathname()).toBe("/accounts/some-id");
      expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    };

    // "Go to sign in" on the list.
    await open();
    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    backAtLink();

    // "Go to sign in" on a tool.
    await open();
    await user.press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    backAtLink();

    // The header's Back on the list.
    await open();
    await user.press(screen.getByTestId("header-back"));
    backAtLink();

    // The system Back (Android's hardware Back), from a tool and then from the list.
    await open();
    await user.press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/tools");
    await act(async () => appRouter.back());
    backAtLink();
  });

  it("an unknown signed-out calculator slug says so and returns to /tools", async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const router = await openApp("/tools/nope");
    expect(screen.getByRole("header", { name: "We could not find that page" })).toBeOnTheScreen();
    expect(
      screen.getByText("The link may be old. Go to calculators to find what you need."),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Go to calculators" }));
    expect(router.getPathname()).toBe("/tools");
  });

  it.each([
    "/page/tools",
    "/calculators/overdraft-cost-and-payoff-calculator",
    "/accounts/some-id",
  ])("deep link %s still shows SignIn first when signed out", async (url) => {
    await openApp(url);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Create account" })).toBeOnTheScreen();
    expect(screen.queryByTestId("calculators")).toBeNull();
    expect(screen.queryByText(/stand-in/)).toBeNull();
  });

  it("signed-out pay rise tool ignores any in-memory Pay hand-over and starts from web's examples", async () => {
    const payPage = selectPayPage({
      profile: { annualSalary: 52_000, employmentType: "employed", taxRegion: "ENGLAND" },
      annualSalary: 52_000,
      taxYear: "2026/27",
    });
    await act(async () => {
      openPayRiseFromPay({ push: jest.fn() }, payPage);
    });
    await openApp("/tools/uk-pay-rise-take-home-calculator");
    expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("39,000");
    expect(screen.queryByTestId("pay-rise-from-pay")).toBeNull();
    // By hand: £39,000 to £40,000 in 2026/27 England: 20% IT (£200) + 8% NI (£80) = £280, £720 kept.
    expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£720");
  });

  it.each(TOOL_ITEMS.map((t) => t.slug))(
    "%s, opened signed out and typed into in every field: no fetch or XMLHttpRequest, nothing stored",
    async (slug) => {
      // Jest's React Native world has no XMLHttpRequest: stand one in that counts every request.
      const xhrOpen = jest.fn();
      Object.defineProperty(globalThis, "XMLHttpRequest", {
        configurable: true,
        value: class {
          open(...args: Array<unknown>) {
            xhrOpen(...args);
          }
          send() {}
          setRequestHeader() {}
          abort() {}
        },
      });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      await openApp(`/tools/${slug}`);
      const ids = screen
        .getAllByTestId(/^(tool-inputs-[a-zA-Z]+|debt-rows-.*(balance|extra))$/)
        .map((field) => stringProp(field, "testID") ?? "");
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        await user.type(screen.getByTestId(id), "5");
      }
      jest.advanceTimersByTime(2000);
      expect(fetchSpy).toHaveBeenCalledTimes(0);
      expect(xhrOpen).toHaveBeenCalledTimes(0);
      expect(mockSetItemAsync).toHaveBeenCalledTimes(0);
      expect(mockDeleteItemAsync).toHaveBeenCalledTimes(0);
      expect(themeWrite).toHaveBeenCalledTimes(0);
      expect(motionWrite).toHaveBeenCalledTimes(0);
    },
  );

  it("signed-out route and helper files import no API client, session, offline cache, Pay hand-over or storage", () => {
    const mobileRoot = resolve(__dirname, "../..");
    const files = [
      ...walkSourceFiles(join(mobileRoot, "app/(signed-out)")),
      ...walkSourceFiles(join(mobileRoot, "src/components/SignedOutAccountPrompt")),
      join(mobileRoot, "src/navigation/signedOutReturn.ts"),
      join(mobileRoot, "src/navigation/webLink.ts"),
    ];
    expect(files.length).toBeGreaterThanOrEqual(7);
    const forbidden = [
      "apiClient",
      "ApiProvider",
      "SessionProvider",
      "auth/session",
      "offlineCache",
      "navigation/shell",
      "payRiseHandOver",
      "expo-secure-store",
      "device/themePreference",
      "device/motionPreference",
      "device/storageKeys",
      "expo-file-system",
    ];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const spec of forbidden) {
        expect([file, spec, source.includes(spec)]).toEqual([file, spec, false]);
      }
    }
  });
  it("nothing the signed-out routes reach imports the API, session, offline cache, saved pay or storage", () => {
    const mobileRoot = resolve(__dirname, "../..");
    const { files, packages } = importClosure(
      ["_layout.tsx", "tools/index.tsx", "tools/[slug].tsx"].map((f) =>
        join(mobileRoot, "app/(signed-out)", f),
      ),
    );
    const reached = files.map((f) => relative(mobileRoot, f));
    // Calculator alone reaches dozens of components: the walk really followed the imports.
    expect(reached.length).toBeGreaterThan(50);
    expect(reached).toContain("src/screens/Calculator/Calculator.tsx");
    expect(
      reached.filter(
        (f) =>
          (f.startsWith("src/data/") && f !== "src/data/useDelayedLoading.ts") ||
          f.startsWith("src/auth/") ||
          f.startsWith("src/features/") ||
          f === "src/navigation/shell.ts" ||
          f === "src/navigation/payRiseHandOver.ts",
      ),
    ).toEqual([]);
    // The theme and Reduce motion stores are the root's (the signed-out screens change neither);
    // nothing else reached may touch the phone's storage.
    const storeOwners = new Set([
      "src/device/themePreference.ts",
      "src/device/motionPreference.ts",
      "src/device/storageKeys.ts",
    ]);
    for (const pkg of [
      "expo-secure-store",
      "expo-file-system",
      "@react-native-async-storage/async-storage",
    ]) {
      const importers = (packages.get(pkg) ?? []).map((f) => relative(mobileRoot, f));
      expect([pkg, importers.filter((f) => !storeOwners.has(f))]).toEqual([pkg, []]);
    }
    expect(
      reached.filter((f) => /\bfetch\(/.test(readFileSync(join(mobileRoot, f), "utf8"))),
    ).toEqual([]);
  });
});
