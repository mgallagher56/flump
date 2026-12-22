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
  const hook = await renderHook(() => useFinishTour(PROFILE), { wrapper });
  return { api, queryClient, hook };
}

describe("useFinishTour", () => {
  it("Start makes one save with the version read and the profile query takes the answer", async () => {
    const { api, queryClient, hook } = await finishWith((body) =>
      savedFrom(PROFILE, body, { updatedAt: "2026-12-01T10:00:01.000Z" }),
    );
    await act(async () => hook.result.current.start({ tax: true }));
    expect(api.calls).toEqual([
      expect.objectContaining({
        method: "PATCH",
        path: "/user-profile",
        ifMatch: expect.any(String),
        body: { introsSeen: ["tour"], enabledPages: ["budget", "tax"] },
      }),
    ]);
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
      introsSeen: ["tour"],
    });
    expect(hook.result.current.error).toBeNull();
    expect(hook.result.current.saving).toBe(false);
  });

  it("Skip saves every switch off", async () => {
    const { api, hook } = await finishWith((body) => savedFrom(PROFILE, body));
    await act(async () => hook.result.current.skip());
    expect(api.calls[0]?.body).toEqual({ introsSeen: ["tour"], enabledPages: ["budget"] });
  });

  it("says a refused save in Settings' words, and a save changed elsewhere as a conflict", async () => {
    const failed = await finishWith(() => fail("server", 500));
    await act(async () => failed.hook.result.current.skip());
    expect(failed.hook.result.current.error).toBe(SAVE.failed);
    const conflict = await finishWith(() => fail("client", 412));
    await act(async () => conflict.hook.result.current.skip());
    expect(conflict.hook.result.current.error).toBe(SAVE.conflict);
  });
});
