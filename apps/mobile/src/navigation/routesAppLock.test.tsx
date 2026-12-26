import { EXPORT } from "@flump/copy/accountData";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { APP_LOCK, LOCKED } from "@flump/copy/appLock";
import { router as appRouter, Stack } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AppState, Dimensions, Linking } from "react-native";
import type { AppStateStatus } from "react-native";
import TabsLayout from "../../app/(app)/(tabs)/_layout";
import HomeTab from "../../app/(app)/(tabs)/index";
import MoreTab from "../../app/(app)/(tabs)/more";
import * as signedInLayout from "../../app/(app)/_layout";
import AiSetUpRoute from "../../app/(app)/ai-set-up";
import OnboardingRoute from "../../app/(app)/onboarding";
import SettingsDataRoute from "../../app/(app)/settings/data";
import SettingsRoute from "../../app/(app)/settings/index";
import SettingsPhoneRoute from "../../app/(app)/settings/phone";
import { LOCK_AFTER_MS } from "../auth/deviceLock";
import type { AppLock } from "../auth/deviceLock";
import { SessionProvider } from "../auth/SessionProvider";
import { closeOpenSheets, sheetGone, sheetUp } from "../components/SheetModal/openSheets";
import { Text } from "../components/Text/Text";
import { ApiProvider } from "../data/ApiProvider";
import { fakeApi, testQueryClient } from "../data/fakeApi";
import { household, routes } from "../features/check-in/checkInTestData";
import { fakeAppLock } from "../testing/fakeAppLock";
import { fakeApp } from "../testing/fakeAppSession";
import type { FakeApp } from "../testing/fakeAppSession";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { linkedPath } from "./nativeIntent";

/**
 * App lock with the real signed-in routes (E12 S9, plan 9.10): a system sheet or prompt while
 * unlocked leaves the person where they were, and unlocking after a timed lock brings them back to
 * the page they were on, although the shell is not rendered at all while locked.
 */
let appStateListeners: Array<(next: AppStateStatus) => void> = [];
let clock = 1_000_000;
let confirms = false;

async function appState(next: AppStateStatus) {
  await act(async () => {
    for (const listener of appStateListeners) {
      listener(next);
    }
  });
}

function testLock(): AppLock {
  const { lock, biometrics } = fakeAppLock({ now: () => clock });
  // The prompt that comes by itself is cancelled, so each test sees the lock and presses Unlock.
  biometrics.confirm.mockImplementation(async () => confirms);
  return lock;
}

let current: { app: FakeApp; api: ReturnType<typeof fakeApi> };

function Root() {
  return (
    <ThemeProvider scheme="light">
      <SessionProvider
        app={{
          ...current.app.app,
          apiBaseUrl: "https://api.test.invalid",
          api: current.api.client,
        }}
      >
        <ApiProvider client={current.api.client} queryClient={testQueryClient()}>
          <Stack screenOptions={{ headerShown: false }} />
        </ApiProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

async function openLocked(
  initialUrl: string,
  person = household(),
  over: Parameters<typeof routes>[1] = {},
) {
  const app = fakeApp({ status: "signedIn" }, { appLock: testLock() });
  current = { app, api: fakeApi(routes(person, over)) };
  const router = await renderRouter(
    {
      _layout: Root,
      "(app)/_layout": signedInLayout,
      "(app)/(tabs)/_layout": TabsLayout,
      "(app)/(tabs)/index": HomeTab,
      "(app)/(tabs)/more": MoreTab,
      "(app)/(tabs)/accounts": () => null,
      "(app)/(tabs)/budget": () => null,
      "(app)/(tabs)/pay": () => null,
      "(app)/(tabs)/tax": () => null,
      "(app)/(tabs)/invoicing": () => null,
      "(app)/(tabs)/savings": () => null,
      "(app)/(tabs)/pension": () => null,
      "(app)/(tabs)/retirement": () => null,
      "(app)/(tabs)/debt": () => null,
      "(app)/(tabs)/mortgage": () => null,
      "(app)/settings/index": SettingsRoute,
      "(app)/settings/data": SettingsDataRoute,
      "(app)/settings/phone": SettingsPhoneRoute,
      // Every screen the signed-in stack declares is in the map, as in the app's own folder.
      "(app)/check-in": () => null,
      "(app)/onboarding": OnboardingRoute,
      "(app)/ai-set-up": AiSetUpRoute,
      "(app)/accounts/history": () => null,
      "(app)/accounts/your-year": () => null,
      "(app)/accounts/[id]": () => null,
      "(app)/accounts/new": () => null,
      "(app)/accounts/[id]/edit": () => null,
      "(app)/calculators/[slug]": () => null,
      "(app)/page/[key]": () => null,
      "(app)/split": () => <Text>Shared group stand-in</Text>,
      "(app)/+not-found": () => null,
    },
    { initialUrl },
  );
  // A cold start: locked, then Unlock.
  expect(await screen.findByText(LOCKED.heading)).toBeOnTheScreen();
  await unlock();
  return { app, router };
}

async function unlock() {
  confirms = true;
  await act(async () => {
    await fireEvent.press(
      screen.getByRole("button", { name: APP_LOCK.openWithBiometrics("faceId") }),
    );
  });
  confirms = false;
}

/** Home for someone who has not seen the tour, which goes straight to it. */
async function openNew() {
  const h = household();
  const profile = { ...h.profile, onboardingCompleted: false, introsSeen: [] };
  const { router } = await openLocked("/", { ...h, profile });
  expect(await screen.findByTestId("intro-tour")).toBeOnTheScreen();
  return router;
}

/** Links go to whoever listens at that moment, then to the page they open, as Expo Router does. */
async function openWithLinks(initialUrl: string) {
  const live = new Set<(event: { url: string }) => void>();
  jest.spyOn(Linking, "addEventListener").mockImplementation((_type, handler) => {
    live.add(handler);
    return { remove: () => void live.delete(handler) };
  });
  const { router } = await openLocked(initialUrl);
  const press = (url: string) => {
    for (const listener of live) {
      listener({ url });
    }
    appRouter.navigate(linkedPath(url) ?? "/");
  };
  return { router, press };
}

/** Away for the lock's time, then Unlock. */
async function timedLockThenUnlock() {
  await appState("background");
  clock += LOCK_AFTER_MS;
  await appState("active");
  expect(screen.getByText(LOCKED.heading)).toBeOnTheScreen();
  await unlock();
}

// A phone's window: Jest's own (750 wide) is a tablet's, which has the sidebar, not the tab bar
// (tablet plan, piece 2; its routes are tested at the end of routes.test.tsx).
beforeEach(() => {
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
});
afterEach(() => jest.restoreAllMocks());

describe("app lock with the signed-in routes", () => {
  beforeEach(() => {
    jest.useRealTimers();
    appStateListeners = [];
    clock = 1_000_000;
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateListeners.push(handler);
      return { remove: () => undefined };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it.each<Array<AppStateStatus>>([
    ["inactive", "active"],
    ["inactive", "background", "active"],
  ])("an export whose share sheet takes the app %s finishes on Data", async (...trip) => {
    const { app, router } = await openLocked("/settings/data");
    expect(router.getPathname()).toBe("/settings/data");
    let share: (outcome: "shared") => void = () => undefined;
    app.accountData.exportData.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          share = resolve;
        }),
    );
    await act(async () => fireEvent.press(screen.getByTestId("export-data-button")));
    // The share sheet is up: the app leaves the foreground, then comes back when it closes.
    for (const next of trip) {
      await appState(next);
    }
    await act(async () => share("shared"));
    expect(router.getPathname()).toBe("/settings/data");
    expect(screen.getByText(EXPORT.shared)).toBeOnTheScreen();
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
  });

  it("keeps the AI app picked through a lock while the person was in that app", async () => {
    await openLocked("/ai-set-up", household(), {
      "GET /features": () => ({ features: ["aiSetUp", "connectAi", "imports", "plus"] }),
      "GET /me/entitlements": () => ({ plus: true, until: null, source: null, shared: false }),
      "GET /imports": () => [],
    });
    const claude = await screen.findByRole("radio", { name: /^Claude/ });
    await act(async () => fireEvent.press(claude));
    await act(async () => fireEvent.press(screen.getByRole("button", { name: AI_SET_UP.next })));
    expect(await screen.findByText(AI_SET_UP.before.hasPlus)).toBeOnTheScreen();
    await timedLockThenUnlock();
    expect(await screen.findByText(AI_SET_UP.before.hasPlus)).toBeOnTheScreen();
    expect(screen.getByText(/who make Claude/)).toBeOnTheScreen();
  });

  it("a system sheet while unlocked keeps the page", async () => {
    const { router } = await openLocked("/settings/phone");
    await appState("inactive");
    await appState("active");
    expect(router.getPathname()).toBe("/settings/phone");
    expect(screen.getByTestId("settings-phone")).toBeOnTheScreen();
  });

  it("unlocking after a timed lock comes back to the page the person was on", async () => {
    const { router } = await openLocked("/settings/phone");
    await appState("background");
    clock += LOCK_AFTER_MS;
    await appState("active");
    expect(screen.getByText(LOCKED.heading)).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-phone")).toBeNull();
    await unlock();
    expect(router.getPathname()).toBe("/settings/phone");
    expect(screen.getByTestId("settings-phone")).toBeOnTheScreen();
  });

  it("a page opened from More comes back on its stack: Back goes to Settings, then More with the tab bar", async () => {
    const { router } = await openLocked("/more");
    expect(await screen.findByLabelText("Main navigation")).toBeOnTheScreen();
    await act(async () => appRouter.push("/settings"));
    await act(async () => appRouter.push("/settings/phone"));
    expect(router.getPathname()).toBe("/settings/phone");
    await timedLockThenUnlock();
    expect(router.getPathname()).toBe("/settings/phone");
    expect(screen.getByTestId("settings-phone")).toBeOnTheScreen();
    // The device check: Profile came back alone, with no Back, and system Back left the app.
    expect(appRouter.canGoBack()).toBe(true);
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/settings");
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/more");
    expect(screen.getByLabelText("Main navigation")).toBeOnTheScreen();
    // More was opened from Home, so Back from it is Home, as before the lock.
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/");
  });

  it("a tab comes back as that tab, with the tab bar", async () => {
    const { router } = await openLocked("/");
    expect(await screen.findByLabelText("Main navigation")).toBeOnTheScreen();
    await act(async () => appRouter.navigate("/budget"));
    expect(router.getPathname()).toBe("/budget");
    await timedLockThenUnlock();
    expect(router.getPathname()).toBe("/budget");
    expect(screen.getByLabelText("Main navigation")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: /Budget/, selected: true })).toBeOnTheScreen();
  });

  describe("a link, such as a widget's button (F4)", () => {
    it.each(["before the app is active", "while the lock shows"])(
      "pressed %s, opens once after Unlock, on top of the page before it",
      async (when) => {
        const { router, press } = await openWithLinks("/settings/phone");
        await appState("background");
        clock += LOCK_AFTER_MS;
        if (when === "while the lock shows") {
          await appState("active");
          await act(async () => press("flump://quick/addDebt"));
        } else {
          await act(async () => {
            press("flump://quick/addDebt");
            for (const listener of appStateListeners) {
              listener("active");
            }
          });
        }
        expect(screen.getByText(LOCKED.heading)).toBeOnTheScreen();
        await unlock();
        expect(router.getPathname()).toBe("/accounts/new");
        await act(async () => appRouter.back());
        expect(router.getPathname()).toBe("/settings/phone");
        // Used once: the next lock comes back to the page, not to the old link.
        await timedLockThenUnlock();
        expect(router.getPathname()).toBe("/settings/phone");
      },
    );

    it("still waiting for a half-filled form when the lock comes on, opens after Unlock", async () => {
      const { router, press } = await openWithLinks("/settings/phone");
      const form = { close: undefined };
      const formGone = sheetUp(form);
      const waited = closeOpenSheets();
      await act(async () => press("flump://quick/addDebt"));
      await act(async () => appRouter.back());
      await timedLockThenUnlock();
      expect(router.getPathname()).toBe("/accounts/new");
      formGone();
      sheetGone(form);
      await waited;
    });

    it("opened with no lock in between, is not opened again by a later lock", async () => {
      const { router, press } = await openWithLinks("/settings/phone");
      await act(async () => press("flump://quick/addDebt"));
      expect(router.getPathname()).toBe("/accounts/new");
      await act(async () => appRouter.back());
      await timedLockThenUnlock();
      expect(router.getPathname()).toBe("/settings/phone");
    });
  });

  describe("someone who has not seen the tour", () => {
    it("comes back to the one tour after Unlock, with Home beneath it", async () => {
      const router = await openNew();
      await timedLockThenUnlock();
      expect(router.getPathname()).toBe("/onboarding");
      expect(await screen.findAllByTestId("intro-tour")).toHaveLength(1);
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/");
      expect(appRouter.canGoBack()).toBe(false);
    });

    it("who left it for another page comes back to that page, not the tour", async () => {
      const router = await openNew();
      await act(async () => appRouter.back());
      await act(async () => appRouter.push("/settings/data"));
      await timedLockThenUnlock();
      expect(router.getPathname()).toBe("/settings/data");
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/");
      expect(screen.queryByTestId("intro-tour")).toBeNull();
    });
  });

  it("signing out from the lock screen restores nothing for the next sign-in", async () => {
    const { app, router } = await openLocked("/settings/phone");
    await appState("background");
    clock += LOCK_AFTER_MS;
    await appState("active");
    await act(async () => {
      await app.app.appLock?.clear();
      app.set({ status: "signedOut", notice: null });
    });
    await act(async () => app.set({ status: "signedIn" }));
    expect(router.getPathname()).not.toBe("/settings/phone");
  });
});
