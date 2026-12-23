import { FEATURE_KEYS } from "@flump/api-contract";
import { SAVE } from "@flump/copy/settings";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { savedFrom } from "../../testing/bodies";
import { useFinishTour } from "./useFinishTour";

const PROFILE = { updatedAt: "2026-12-01T10:00:00.000Z", enabledPages: ["budget"], introsSeen: [] };

async function finishWith(patch: FakeRoute) {
  const api = fakeApi({ "PATCH /user-profile": patch });
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.userProfile(), PROFILE);
  const wrapper = ({ children }: { children: ReactNode }) =>
    withApi(children, api.client, queryClient).ui;
  const onGoStraightTo = jest.fn(() => true);
  const hook = await renderHook(() => useFinishTour(PROFILE, FEATURE_KEYS, onGoStraightTo), {
    wrapper,
  });
  return { api, queryClient, hook, onGoStraightTo };
}

describe("useFinishTour", () => {
  it("makes one save with the version read and the profile query takes the answer", async () => {
    const { api, queryClient, hook } = await finishWith((body) =>
      savedFrom(PROFILE, body, { updatedAt: "2026-12-01T10:00:01.000Z" }),
    );
    await act(async () => hook.result.current.finish(["debt"], []));
    expect(api.calls).toEqual([
      expect.objectContaining({
        method: "PATCH",
        path: "/user-profile",
        ifMatch: expect.any(String),
        body: { introsSeen: ["tour"], enabledPages: ["budget", "debt"] },
      }),
    ]);
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
      introsSeen: ["tour"],
    });
    expect(hook.result.current.error).toBeNull();
    expect(hook.result.current.saving).toBe(false);
  });

  it("with nothing picked saves every switch off", async () => {
    const { api, hook } = await finishWith((body) => savedFrom(PROFILE, body));
    await act(async () => hook.result.current.finish([], []));
    expect(api.calls[0]?.body).toEqual({ introsSeen: ["tour"], enabledPages: ["budget"] });
  });

  it("goes straight to the one area once saved, holding the tour in place meanwhile", async () => {
    const { api, hook, onGoStraightTo } = await finishWith((body) => savedFrom(PROFILE, body));
    await act(async () => hook.result.current.goStraightTo("splitCosts", ["splitCosts"], []));
    expect(api.calls[0]?.body).toEqual({
      // Set-up is left, as by "Save and exit": switching the area off later never brings it back.
      introsSeen: ["tour", "setup"],
      enabledPages: ["budget", "splitCosts"],
    });
    expect(onGoStraightTo).toHaveBeenCalledWith("splitCosts");
    expect(hook.result.current.leaving).toBe(true);
    await act(async () => hook.result.current.goStraightTo("splitCosts", ["splitCosts"], []));
    expect(api.calls).toHaveLength(1);
  });

  it("lets go of the tour when the area did not open, as another page is in front", async () => {
    const { hook, onGoStraightTo } = await finishWith((body) => savedFrom(PROFILE, body));
    onGoStraightTo.mockReturnValue(false);
    await act(async () => hook.result.current.goStraightTo("splitCosts", ["splitCosts"], []));
    expect(hook.result.current).toMatchObject({ saving: false, leaving: false, error: null });
  });

  it("stays on the tour when that save is refused", async () => {
    const { hook, onGoStraightTo } = await finishWith(() => fail("server", 500));
    await act(async () => hook.result.current.goStraightTo("splitCosts", ["splitCosts"], []));
    expect(onGoStraightTo).not.toHaveBeenCalled();
    expect(hook.result.current).toMatchObject({ leaving: false, error: SAVE.failed });
  });

  it("says a refused save in Settings' words, and a save changed elsewhere as a conflict", async () => {
    const failed = await finishWith(() => fail("server", 500));
    await act(async () => failed.hook.result.current.finish([], []));
    expect(failed.hook.result.current.error).toBe(SAVE.failed);
    const conflict = await finishWith(() => fail("client", 412));
    await act(async () => conflict.hook.result.current.finish([], []));
    expect(conflict.hook.result.current.error).toBe(SAVE.conflict);
  });
});
