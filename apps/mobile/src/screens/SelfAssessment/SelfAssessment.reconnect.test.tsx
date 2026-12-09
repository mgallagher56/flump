/**
 * The S18 device check's sequence end to end, with the app's real session, real API client, real
 * offline cache and the session gate (the screen tests fake all four): a record sheet open while the
 * connection drops, values typed offline, the connection back, then Save. The phone's network is a
 * fake `fetch` that hangs offline until the request is aborted, as a connect does with no route.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { CreateTaxRecordRequest } from "@flump/api-contract";
import type { TaxRecordDto } from "@flump/api-contract";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { offlineAwareAccessToken } from "../../auth/offlineAccess";
import { createSession } from "../../auth/session";
import type { Session } from "../../auth/session";
import { SessionProvider } from "../../auth/SessionProvider";
import type { AppSession } from "../../auth/SessionProvider";
import type { TokenStore } from "../../auth/tokenStore";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { createAccountCheck } from "../../data/account";
import { createAppApiClient } from "../../data/apiClient";
import type { AppApiClientOptions } from "../../data/apiClient";
import { ApiProvider } from "../../data/ApiProvider";
import type { CacheStore } from "../../data/cacheStore";
import { testQueryClient } from "../../data/fakeApi";
import { createOfflineCache } from "../../data/offlineCache";
import type { TokenResult, WorkosClient } from "../../data/workos";
import type { Connectivity } from "../../device/connectivity";
import { NOW } from "../../features/check-in/checkInTestData";
import { RECONNECT_STEPS_MS } from "../../features/offline/useSavedFigures";
import { IDS, SELF_EMPLOYED, taxRecord } from "../../features/tax/selfAssessmentTestData";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SessionGate } from "../SessionGate/SessionGate";
import { SelfAssessment } from "./SelfAssessment";

const API = "https://api.test.invalid";
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
// Runtime-built test tokens naming a person (`sub`) and a session (`sid`).
const tokensFor = () => ({
  accessToken: `${b64({ alg: "none" })}.${b64({ sub: "user_a", sid: `sid_${randomUUID()}` })}.x`,
  refreshToken: `r_${randomUUID()}`,
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW());
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

/** The phone's `fetch`, as the app's API client takes it. */
type AppFetch = NonNullable<AppApiClientOptions["fetch"]>;

/** Flump's answer: JSON with a 200. */
const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

/** The phone's network and Flump behind it, with what was sent. */
function phone() {
  let online = true;
  let records: Array<TaxRecordDto> = [];
  const sent: Array<{ method: string; path: string; key: string | null }> = [];
  const fetchImpl: AppFetch = async (input, init = {}) => {
    if (!online) {
      // No route: nothing is sent, and the request waits until it is aborted.
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(new TypeError("aborted")));
      });
    }
    const method = init.method ?? "GET";
    const path = new URL(String(input)).pathname.replace(/^\/v1/, "");
    const key = new Headers(init.headers).get("Idempotency-Key");
    sent.push({ method, path, key });
    if (path === "/user-profile") {
      return answer(SELF_EMPLOYED);
    }
    if (path === "/tax-records" && method === "POST") {
      const saved = taxRecord({
        id: IDS.trading,
        ...CreateTaxRecordRequest.parse(JSON.parse(String(init.body))),
      });
      records = [saved];
      return answer(saved);
    }
    if (path === "/tax-records") {
      return answer(records);
    }
    return answer([]);
  };
  // WorkOS answers while online; offline its call times out.
  const refresh = jest.fn(async (): Promise<TokenResult> => {
    if (online) {
      return { ok: true, tokens: tokensFor() };
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 15_000);
    });
    return { ok: false, reason: "unavailable" };
  });
  return {
    fetchImpl,
    refresh,
    sent,
    setOnline: (next: boolean) => {
      online = next;
    },
  };
}

/** Where the session goes once built, for the client made before it. */
interface SessionSlot {
  session: Session | null;
}

/** The app session as `authDeps` builds it, over the fake network, signed in. */
async function signedInApp(net: ReturnType<typeof phone>) {
  // The client is built before the session it asks, as `authDeps` does.
  const built: SessionSlot = { session: null };
  const api = createAppApiClient({
    apiBaseUrl: API,
    session: {
      getAccessToken: () => (built.session ? offlineAwareAccessToken(built.session)() : null),
      refresh: () => built.session?.refresh() ?? Promise.resolve("ended" as const),
    },
    client: { version: "1.0.0", platform: "android" },
    fetch: net.fetchImpl,
    newIdempotencyKey: () => randomUUID(),
  });
  let stored: string | null = "r_stored";
  const tokens: TokenStore = {
    read: async () => stored,
    save: async (token) => {
      stored = token;
    },
    clear: async () => {
      stored = null;
      return true;
    },
    readOwner: async () => "owner_a",
    saveOwner: async () => undefined,
  };
  const session = createSession({
    config: {
      authBaseUrl: "https://auth.test.invalid",
      clientId: "client_TESTONLY",
      redirectUri: "flump://auth/callback",
    },
    crypto: {
      randomBytes: (n) => new Uint8Array(randomBytes(n)),
      sha256: async (text) => new Uint8Array(createHash("sha256").update(text, "ascii").digest()),
    },
    workos: { refresh: net.refresh, exchangeCode: net.refresh } satisfies WorkosClient,
    tokens,
    openBrowser: jest.fn(),
    checkAccount: createAccountCheck(api),
    endServerSession: jest.fn(async () => "ended" as const),
  });
  built.session = session;
  let sealed: string | null = null;
  const store: CacheStore = {
    read: async () => sealed,
    write: async (text) => {
      sealed = text;
    },
    wipe: async () => {
      sealed = null;
      return true;
    },
  };
  let listener: ((online: boolean) => void) | null = null;
  const connectivity: Connectivity = {
    subscribe: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  };
  const app: AppSession = {
    session,
    api,
    offlineCache: createOfflineCache({
      store,
      now: () => Date.now(),
      owner: async () => "owner_a",
    }),
    connectivity,
    marketingOrigin: "https://m.test.invalid",
    webAppOrigin: "https://app.test.invalid",
  };
  return {
    app,
    api,
    session,
    /** The phone's connection signal, as expo-network reports it. */
    signal: (online: boolean) => act(async () => listener?.(online)),
  };
}

it("a sheet open while the connection drops sends exactly one add once back online, and closes saved", async () => {
  const net = phone();
  const { app, api, session, signal } = await signedInApp(net);
  await render(
    <ThemeProvider scheme="light">
      <SessionProvider app={app}>
        <ApiProvider client={api} queryClient={testQueryClient()}>
          <SessionGate>
            <SelfAssessment
              onSignOut={jest.fn()}
              marketingOrigin="https://m.test.invalid"
              links={{
                website: (route) => ({ url: `https://app.test.invalid${route}`, exact: true }),
                yearRoute: (year) => `/app/self-assessment?year=${year}`,
                sourceRoute: (source, year) => `/app/self-assessment/${source}?year=${year}`,
              }}
              now={NOW}
              onOpenSource={jest.fn()}
              onOpenPay={jest.fn()}
              onOpenAccounts={jest.fn()}
            />
          </SessionGate>
        </ApiProvider>
      </SessionProvider>
    </ThemeProvider>,
  );
  await wait(0);
  await screen.findByTestId("self-assessment-empty");
  await user().press(screen.getByRole("button", { name: "Add income or expense" }));
  await user().press(screen.getByRole("button", { name: "Self-employed income" }));
  await user().type(await screen.findByTestId("tax-record-form-name"), "Design work");

  // Flight mode on: the notice shows and Save is off. Values typed now stay.
  net.setOnline(false);
  await signal(false);
  await wait(0);
  expect(screen.getByTestId("tax-record-form-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
  await user().type(screen.getByTestId("tax-record-form-amount"), "2000");
  // A timed quiet reconnect starts while offline and waits on WorkOS.
  await wait(RECONNECT_STEPS_MS[0] + 1000);

  // Flight mode off: signed in again once the waiting reconnect gives up and the next one answers.
  net.setOnline(true);
  await signal(true);
  await wait(15_000);
  expect(session.getState()).toEqual({ status: "signedIn" });
  expect(screen.queryByTestId("tax-record-form-offline")).toBeNull();
  expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Design work");

  const before = net.sent.length;
  await user().press(screen.getByTestId("tax-record-form-save"));
  await wait(0);
  const posts = net.sent.slice(before).filter((call) => call.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0]?.path).toBe("/tax-records");
  expect(posts[0]?.key).not.toBeNull();
  expect(screen.queryByTestId("tax-record-sheet")).toBeNull();
  expect(screen.getByText("Saved")).toBeOnTheScreen();
});
