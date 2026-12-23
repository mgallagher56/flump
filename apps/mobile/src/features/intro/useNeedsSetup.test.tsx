import type { FeatureKey } from "@flump/api-contract";
import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { AppProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useNeedsSetup } from "./useNeedsSetup";

const STRAIGHT_IN = {
  onboardingCompleted: false,
  introsSeen: ["tour"],
  enabledPages: ["accounts", "budget", "savings", "splitCosts"],
};

/** `open` is the areas already read; left out, none has been. */
async function needsSetup(
  profile: AppProfile | null | undefined,
  open?: ReadonlyArray<FeatureKey>,
) {
  const api = fakeApi({ "GET /features": () => new Promise(() => {}) });
  const queryClient = testQueryClient();
  if (open) {
    queryClient.setQueryData(queryKeys.features(), { features: open });
  }
  const wrapper = ({ children }: { children: ReactNode }) =>
    withApi(children, api.client, queryClient).ui;
  const { result } = await renderHook(() => useNeedsSetup(profile), { wrapper });
  return { needs: result.current, asked: api.calls.length };
}

describe("useNeedsSetup", () => {
  it("is so for no profile or set-up not finished, without reading the open areas", async () => {
    expect(await needsSetup(null)).toEqual({ needs: true, asked: 0 });
    expect(await needsSetup({ onboardingCompleted: false })).toEqual({ needs: true, asked: 0 });
    // Joined a group by a link, and has not been asked the question yet.
    expect(await needsSetup({ ...STRAIGHT_IN, introsSeen: [] })).toEqual({ needs: true, asked: 0 });
  });

  it("is not so once finished or left, or while the profile is not read yet", async () => {
    expect(await needsSetup({ onboardingCompleted: true })).toEqual({ needs: false, asked: 0 });
    // Left with "Save and exit": Flump opens, and Home has the way back.
    const left = { onboardingCompleted: false, introsSeen: ["tour" as const, "setup" as const] };
    expect(await needsSetup(left)).toEqual({ needs: false, asked: 0 });
    expect(await needsSetup(undefined)).toEqual({ needs: false, asked: 0 });
  });

  it("lets in someone who picked an area that needs no figures, while it is open", async () => {
    expect((await needsSetup(STRAIGHT_IN, ["budget", "splitCosts"])).needs).toBe(false);
    expect((await needsSetup(STRAIGHT_IN, ["budget"])).needs).toBe(true);
    // Not read yet: asked for, and let in until the answer says it has closed since.
    expect(await needsSetup(STRAIGHT_IN)).toEqual({ needs: false, asked: 1 });
  });
});
