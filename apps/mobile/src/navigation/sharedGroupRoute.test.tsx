import { APP_LOCK, LOCKED } from "@flump/copy/accountData";
import { SIGN_IN_CODE } from "@flump/copy/signIn";
import { userEvent } from "@testing-library/react-native";
import { router as appRouter, Stack } from "expo-router";
import { act, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { useSyncExternalStore } from "react";
import { Alert, AppState, BackHandler, Linking } from "react-native";
import SignedInLayout, { unstable_settings as signedInSettings } from "../../app/(app)/_layout";
import SharedGroupRoute from "../../app/(app)/split";
import SplitCostsRoute from "../../app/(app)/split-costs/index";
import SignedOutLayout from "../../app/(signed-out)/_layout";
import { createAppLock } from "../auth/deviceLock";
import { sessionHoldsData } from "../auth/sessionMachine";
import type { SessionState } from "../auth/sessionMachine";
import { SessionProvider } from "../auth/SessionProvider";
import { Text } from "../components/Text/Text";
import { ApiProvider } from "../data/ApiProvider";
import { fakeApi, realClient, testQueryClient } from "../data/fakeApi";
import type { SignInCodes } from "../data/signInCodes";
import { GROUP, SHARED_LISBON } from "../data/splitCostsTestData";
import { deviceSplitLink } from "../device/splitLink";
import { DEVICE_LOCK_KEY } from "../device/storageKeys";
import { household, routes } from "../features/check-in/checkInTestData";
import { fakeApp } from "../testing/fakeAppSession";
import type { FakeApp } from "../testing/fakeAppSession";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { openSystemPath } from "./nativeIntent";

/**
 * A Group expenses share link through the app's real layout: the group with nobody signed in, in
 * place of the sign-in screen; the ways to and from it; and the same address signed in, behind the
 * app lock, where the reader can join.
 */
const TOKEN = `${"a1B2c3D4e5".repeat(4)}xyz`;
const SIGNED_OUT: SessionState = { status: "signedOut", notice: null };

jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: View };
});

let current: { app: FakeApp; client: ReturnType<typeof realClient>["client"] };
let queryClient: ReturnType<typeof testQueryClient>;

function Root() {
  const { app, client } = current;
  const { status } = useSyncExternalStore(app.session.subscribe, app.session.getState);
  return (
    <ThemeProvider scheme="light">
      <SessionProvider app={{ ...app.app, api: client }}>
        <ApiProvider client={client} queryClient={queryClient} signedIn={sessionHoldsData(status)}>
          <Stack screenOptions={{ headerShown: false }} />
        </ApiProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

const nothing = () => null;

async function openApp(url: string, state: SessionState, over: Parameters<typeof fakeApp>[1] = {}) {
  // As on the phone: nothing is known of a sign-in until it has looked for one.
  const app = fakeApp({ status: "loading" }, over);
  const api = fakeApi(
    routes(household(), {
      "POST /split-links/open": () => SHARED_LISBON,
      "POST /split-links/join": () => ({ groupId: GROUP }),
      "GET /split-groups": () => ({ groups: [] }),
      "GET /features": () => ({ features: ["splitCosts"] }),
      "GET /features/public": () => ({ features: [] }),
    }),
  );
  // The app's own client, so a call that needs a sign-in never leaves a phone that has none.
  const { client, sent } = realClient(api, () =>
    sessionHoldsData(app.session.getState().status) ? "access_1" : null,
  );
  current = { app, client };
  queryClient = testQueryClient();
  const path = await openSystemPath({ path: url, initial: true });
  const router = await renderRouter(
    {
      _layout: Root,
      "(app)/_layout": { default: SignedInLayout, unstable_settings: signedInSettings },
      "(app)/(tabs)/_layout": () => <Text>Tabs stand-in</Text>,
      "(app)/(tabs)/index": nothing,
      "(app)/split": SharedGroupRoute,
      "(app)/split-costs/index": SplitCostsRoute,
      "(app)/split-costs/[id]": () => <Text>Group stand-in</Text>,
      "(app)/check-in": nothing,
      "(app)/onboarding": nothing,
      "(app)/accounts/history": nothing,
      "(app)/accounts/your-year": nothing,
      "(app)/accounts/[id]": nothing,
      "(app)/accounts/new": nothing,
      "(app)/accounts/[id]/edit": nothing,
      "(app)/calculators/[slug]": nothing,
      "(app)/page/[key]": nothing,
      "(app)/+not-found": nothing,
      "(signed-out)/_layout": SignedOutLayout,
      "(signed-out)/tools/index": () => <Text>Calculators stand-in</Text>,
      "(signed-out)/tools/[slug]": nothing,
    },
    { initialUrl: path ?? "/" },
  );
  await act(async () => app.set(state));
  return {
    app,
    api,
    sent,
    router,
    user: userEvent.setup({ advanceTimers: jest.advanceTimersByTime }),
  };
}

const LINK = `flump://split/${TOKEN}`;
const group = () => screen.findByRole("header", { name: "Lisbon" });

/** Presses Android's own Back as the phone does: the newest listener first, until one deals with it. */
async function pressAndroidBack(listen: jest.SpiedFunction<typeof BackHandler.addEventListener>) {
  const listeners = listen.mock.calls.map(([, pressed]) => pressed).toReversed();
  let handled = false;
  await act(async () => {
    handled = listeners.some(
      (pressed) => pressed({ type: "hardwareBackPress", timeStamp: 0 }) === true,
    );
  });
  return handled;
}

const ownSignInCodes = (mode: SignInCodes["mode"]): SignInCodes => ({
  mode,
  sendCode: async () => ({ problem: "unavailable" }),
  checkCode: async () => ({ problem: "unavailable" }),
});
const OWN_MODE = { checkUrl: "https://app.flump.test/sign-in-check" };

describe("a shared group's address in the app", () => {
  afterEach(async () => {
    await act(async () => deviceSplitLink().clear());
  });

  it("signed out, opens the group and not the sign-in screen, with the secret in no route", async () => {
    const { router, sent } = await openApp(LINK, SIGNED_OUT);
    expect(await group()).toBeOnTheScreen();
    // Both reads reach the server with nobody signed in.
    await waitFor(() =>
      expect(sent).toEqual([
        { path: "/split-links/open", authorization: null },
        { path: "/features/public", authorization: null },
      ]),
    );
    expect(router.getPathname()).toBe("/split");
    expect(JSON.stringify(router.getRouterState())).not.toContain(TOKEN);
    expect(screen.queryByTestId("sign-in-card")).toBeNull();
  });

  it.each([
    ["signed out", SIGNED_OUT],
    ["signed in", { status: "signedIn" } satisfies SessionState],
  ])("a link opened with the app already open, %s, shows the group", async (_, state) => {
    const { router } = await openApp("flump://page/tools", state);
    const path = await openSystemPath({ path: LINK, initial: false });
    expect(path).toBe("/split");
    await act(async () => appRouter.navigate("/split"));
    expect(await group()).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/split");
  });

  it("Back goes to sign in, which leads back to the group while its link is held", async () => {
    const { router, user } = await openApp(LINK, SIGNED_OUT);
    await group();
    await user.press(screen.getByTestId("header-back"));
    expect(router.getPathname()).toBe("/");
    expect(screen.getByTestId("sign-in-card")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Open the group you were sent" }));
    expect(router.getPathname()).toBe("/split");
    expect(await group()).toBeOnTheScreen();
  });

  it("the calculators are one press away, and Back from them returns to the group", async () => {
    const { router, user } = await openApp(LINK, SIGNED_OUT);
    await user.press(await screen.findByRole("button", { name: "Use calculators" }));
    expect(router.getPathname()).toBe("/tools");
    await user.press(screen.getByTestId("header-back"));
    expect(router.getPathname()).toBe("/split");
    expect(await group()).toBeOnTheScreen();
  });

  it("signing in from the group stays on it, as the same person, and offers joining", async () => {
    const { app, router, user } = await openApp(LINK, SIGNED_OUT);
    await user.press(await screen.findByRole("button", { name: "Sam" }));
    await user.press(screen.getByRole("button", { name: "Get started" }));
    expect(app.session.signIn).toHaveBeenCalledWith("sign-up");
    await act(async () => app.set({ status: "signedIn" }));
    expect(router.getPathname()).toBe("/split");
    expect(await screen.findByRole("button", { name: "Join this group" })).toBeOnTheScreen();
    expect(screen.getByText("You are looking at this as Sam.")).toBeOnTheScreen();
  });

  it.each([SIGNED_OUT, { status: "sessionEnded" } satisfies SessionState])(
    "signs in on Flump's own screen while that is on, and both ways back return to the group: $status",
    async (state) => {
      const listen = jest.spyOn(BackHandler, "addEventListener");
      const signInCodes = ownSignInCodes(async () => OWN_MODE);
      const { app, router, user } = await openApp(LINK, state, { signInCodes });
      await user.press(await screen.findByRole("button", { name: "Get started" }));
      expect(await screen.findByTestId("sign-in-code")).toBeOnTheScreen();
      expect(app.session.signIn).not.toHaveBeenCalled();
      await user.press(screen.getByRole("button", { name: SIGN_IN_CODE.back }));
      expect(await group()).toBeOnTheScreen();

      await user.press(screen.getByRole("button", { name: "Get started" }));
      expect(await screen.findByTestId("sign-in-code")).toBeOnTheScreen();
      expect(await pressAndroidBack(listen)).toBe(true);
      expect(await group()).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/split");
      listen.mockRestore();
    },
  );

  it("cannot be asked twice while it finds out which sign-in is on", async () => {
    const mode = jest.fn(() => new Promise<null>(() => {}));
    const { user } = await openApp(LINK, SIGNED_OUT, { signInCodes: ownSignInCodes(mode) });
    await user.press(await screen.findByRole("button", { name: "Get started" }));
    expect(screen.getByRole("button", { name: "Get started" })).toBeDisabled();
  });

  it("after the session ended, Back from the group leaves a way to it", async () => {
    const { router, user } = await openApp(LINK, { status: "sessionEnded" });
    await group();
    await user.press(screen.getByTestId("header-back"));
    expect(screen.getByRole("header", { name: "You have been signed out" })).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Open the group you were sent" }));
    expect(router.getPathname()).toBe("/split");
    expect(await group()).toBeOnTheScreen();
  });

  it("joining opens the group as one of their own", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { router, user } = await openApp(LINK, { status: "signedIn" });
    await user.press(await screen.findByRole("button", { name: "Sam" }));
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    const buttons = alert.mock.calls.at(-1)?.[2];
    await act(async () => {
      buttons?.find((b) => b.text === "Join group")?.onPress?.();
    });
    await waitFor(() => expect(router.getPathname()).toBe(`/split-costs/${GROUP}`));
    expect(screen.getByText("Group stand-in")).toBeOnTheScreen();
    expect(deviceSplitLink().getState().link).toBeNull();
    alert.mockRestore();
  });

  it.each([SIGNED_OUT, { status: "sessionEnded" } satisfies SessionState])(
    "the app switcher shows a cover and not the group: $status",
    async (state) => {
      // The test set-up has this mocked already, so it is cleared and not restored.
      const listen = jest.spyOn(AppState, "addEventListener").mockClear();
      await openApp(LINK, state);
      await group();
      const tell = (next: "active" | "inactive") =>
        act(async () => {
          for (const [event, listener] of listen.mock.calls) {
            if (event === "change") {
              listener(next);
            }
          }
        });
      await tell("inactive");
      expect(screen.getByTestId("app-switcher-cover")).toBeOnTheScreen();
      await tell("active");
      expect(screen.queryByTestId("app-switcher-cover")).toBeNull();
    },
  );

  it("Android's own Back goes to sign in too, and does not close the app", async () => {
    const listen = jest.spyOn(BackHandler, "addEventListener");
    const { router } = await openApp(LINK, SIGNED_OUT);
    await group();
    expect(await pressAndroidBack(listen)).toBe(true);
    expect(router.getPathname()).toBe("/");
    listen.mockRestore();
  });

  it("signed in with the app lock on, nothing is read or shown until it is unlocked", async () => {
    const appLock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => 3,
        authenticateAsync: async () => ({ success: true }),
      },
      store: {
        getItemAsync: async (key: string) => (key === DEVICE_LOCK_KEY ? "on" : null),
        setItemAsync: async () => undefined,
        deleteItemAsync: async () => undefined,
      },
      accessible: 0,
      now: () => 1_000_000,
      isExempt: () => false,
      prompts: { unlock: APP_LOCK.promptUnlock, turnOn: "", turnOff: "" },
    });
    const { api, user } = await openApp(LINK, { status: "signedIn" }, { appLock });
    expect(await screen.findByText(LOCKED.heading)).toBeOnTheScreen();
    expect(screen.queryByText("Lisbon")).toBeNull();
    expect(api.calls.some((c) => c.path === "/split-links/open")).toBe(false);
    await user.press(screen.getByRole("button", { name: LOCKED.unlock }));
    expect(await group()).toBeOnTheScreen();
  });

  it("a link nobody could have made says it does not work, with a way on", async () => {
    const { api, router, user } = await openApp("flump://split/abc", SIGNED_OUT);
    expect(await screen.findByText("This link does not work")).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    expect(router.getPathname()).toBe("/");
  });

  it("with no link ever opened, the address shows sign-in like any other", async () => {
    await openApp("flump://split", SIGNED_OUT);
    expect(screen.getByTestId("sign-in-card")).toBeOnTheScreen();
    expect(screen.queryByTestId("sign-in-shared-group")).toBeNull();
  });

  it("the privacy link goes to the notice's part for people named in a group", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { user } = await openApp(LINK, SIGNED_OUT);
    await group();
    await user.press(screen.getByTestId("shared-group-privacy"));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/privacy\/?#expense-groups$/));
    open.mockRestore();
  });
});
