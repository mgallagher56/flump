import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { useSectionIntroProfile } from "./useSectionIntroProfile";

/** The profile fields the hook reads; `introsSeen` is missing from an older backend's. */
interface ProfileStub {
  readonly updatedAt: string;
  readonly enabledPages: ReadonlyArray<string>;
  readonly introsSeen?: ReadonlyArray<string>;
}

// The test reads the request sent, not the answer.
async function hookWith(profile: ProfileStub, patch: FakeRoute = () => profile) {
  const api = fakeApi({ "GET /user-profile": () => profile, "PATCH /user-profile": patch });
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.userProfile(), profile);
  const wrapper = ({ children }: { children: ReactNode }) =>
    withApi(children, api.client, queryClient).ui;
  const hook = await renderHook(() => useSectionIntroProfile(), { wrapper });
  return { api, hook };
}

describe("useSectionIntroProfile", () => {
  it("reads the switches and intros seen, and saves the intros with the version read", async () => {
    const { api, hook } = await hookWith({
      updatedAt: "2026-12-01T10:00:00.000Z",
      enabledPages: ["tax"],
      introsSeen: ["tour"],
    });
    expect(hook.result.current).toMatchObject({
      ready: true,
      enabledPages: ["tax"],
      introsSeen: ["tour"],
    });
    await act(() => hook.result.current.onSeen(["tour", "tax", "later"]));
    await waitFor(() =>
      expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([
        expect.objectContaining({
          ifMatch: expect.any(String),
          body: { introsSeen: ["tour", "tax"] },
        }),
      ]),
    );
  });

  it("a refused save throws nothing and leaves the intros seen as they were", async () => {
    const profile = {
      updatedAt: "2026-12-01T10:00:00.000Z",
      enabledPages: ["tax"],
      introsSeen: ["tour"],
    };
    const { api, hook } = await hookWith(profile, () => fail("server", 500));
    await act(() => hook.result.current.onSeen(["tour", "tax"]));
    await waitFor(() => expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(1));
    expect(hook.result.current.introsSeen).toEqual(["tour"]);
  });

  it("is not ready for an older backend's profile with no intros seen", async () => {
    const { hook } = await hookWith({
      updatedAt: "2026-12-01T10:00:00.000Z",
      enabledPages: ["tax"],
    });
    expect(hook.result.current.ready).toBe(false);
  });
});
