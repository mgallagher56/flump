import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import { isFeatureOn, isPlusForTwoOn, useFeaturesRead } from "./features";
import { queryKeys } from "./queryKeys";

describe("isFeatureOn", () => {
  it("counts every area as open while the flags are not known", () => {
    expect(isFeatureOn(null, "debt")).toBe(true);
    expect(isFeatureOn(undefined, "debt")).toBe(true);
  });

  it("follows the list once it is read", () => {
    expect(isFeatureOn(["pay", "budget"], "budget")).toBe(true);
    expect(isFeatureOn(["pay", "budget"], "debt")).toBe(false);
    expect(isFeatureOn([], "pay")).toBe(false);
  });
});

describe("isPlusForTwoOn", () => {
  it("is off until the flags say it is on", () => {
    expect(isPlusForTwoOn(null)).toBe(false);
    expect(isPlusForTwoOn(["plus"])).toBe(false);
    expect(isPlusForTwoOn(["plus", "plusForTwo"])).toBe(true);
  });
});

function setUp(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  return { api, queryClient, wrapper };
}

const noop = (): void => undefined;

/** Real time passing, for react-query's batched notice to reach a hook. */
const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const featureReads = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((call) => call.path === "/features").length;

describe("useFeaturesRead", () => {
  beforeEach(() => jest.useRealTimers());

  it("waits for the first read, then follows the list", async () => {
    // The read is held open so the waiting state can be seen: an answer that resolves at once can
    // land inside the awaited render, as it did on CI.
    let release = noop;
    const { api, wrapper } = setUp({
      "GET /features": () =>
        new Promise((resolve) => {
          release = () => resolve({ features: ["pay"] });
        }),
    });
    const { result } = await renderHook(() => useFeaturesRead(), { wrapper });
    await waitFor(() => expect(featureReads(api)).toBe(1));
    expect(result.current.waiting).toBe(true);
    expect(result.current.features).toBeNull();
    await act(async () => release());
    await waitFor(() => expect(result.current.waiting).toBe(false));
    expect(result.current.features).toEqual(["pay"]);
    expect(featureReads(api)).toBe(1);
  });

  it("stops waiting for good once a read has failed, also while a later read is on its way", async () => {
    // The first read fails (404, as against a backend without the flags); the next is held open.
    let release = noop;
    let reads = 0;
    const { api, queryClient, wrapper } = setUp({
      "GET /features": () => {
        reads += 1;
        if (reads === 1) {
          fail("not-found", 404);
        }
        return new Promise((resolve) => {
          release = () => resolve({ features: ["pay"] });
        });
      },
    });
    const { result } = await renderHook(() => useFeaturesRead(), { wrapper });
    await waitFor(() => expect(result.current.waiting).toBe(false));
    expect(result.current.features).toBeNull();
    // A later read (a page mounting, the app coming back) puts the query back to "pending" with
    // no data: that must not read as the first read again, or a page waiting on it unmounts and
    // mounts in a loop, reading again each time.
    await act(async () => {
      void queryClient.refetchQueries({ queryKey: queryKeys.features() });
      // Long enough for the query's change to reach the hook (react-query batches on a timer);
      // without the fix, the hook reads waiting by then.
      await pause(20);
    });
    expect(featureReads(api)).toBe(2);
    expect(queryClient.getQueryState(queryKeys.features())?.status).toBe("pending");
    expect(result.current.waiting).toBe(false);
    await act(async () => release());
    await waitFor(() => expect(result.current.features).toEqual(["pay"]));
    expect(result.current.waiting).toBe(false);
  });

  it("does not wait while it is not reading (offline)", async () => {
    const { wrapper } = setUp({});
    const { result } = await renderHook(() => useFeaturesRead({ enabled: false }), { wrapper });
    expect(result.current.waiting).toBe(false);
  });
});
