import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useYourYearParts } from "./useYourYearParts";

const saved: { yourYearHidden: Array<string> | null } = { yourYearHidden: null };
const updateProfile = vi.fn<(updates: { yourYearHidden: Array<string> }) => Promise<void>>();
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({ profile: saved, updateProfile }),
}));

/** A save that waits until it is let go. */
const held = () => {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  updateProfile.mockReturnValueOnce(promise);
  return { resolve, reject };
};

describe("useYourYearParts", () => {
  beforeEach(() => {
    saved.yourYearHidden = null;
    updateProfile.mockReset();
  });

  it("shows every part until one is hidden, and saves the hidden ones", async () => {
    const save = held();
    const { result } = renderHook(() => useYourYearParts());
    expect(result.current.shown).toEqual(["netWorth", "own", "owe", "accounts", "years"]);
    act(() => result.current.onChange("owe", false));
    // At once, before the save lands.
    expect(result.current.shown).toEqual(["netWorth", "own", "accounts", "years"]);
    expect(updateProfile).toHaveBeenCalledWith({ yourYearHidden: ["owe"] });
    saved.yourYearHidden = ["owe"];
    await act(async () => save.resolve());
    expect(result.current.shown).toEqual(["netWorth", "own", "accounts", "years"]);
  });

  it("keeps both of two quick choices", async () => {
    const first = held();
    const second = held();
    const { result } = renderHook(() => useYourYearParts());
    act(() => result.current.onChange("own", false));
    act(() => result.current.onChange("years", false));
    expect(updateProfile).toHaveBeenLastCalledWith({ yourYearHidden: ["own", "years"] });
    saved.yourYearHidden = ["own"];
    await act(async () => first.resolve());
    expect(result.current.shown).toEqual(["netWorth", "owe", "accounts"]);
    saved.yourYearHidden = ["own", "years"];
    await act(async () => second.resolve());
    expect(result.current.shown).toEqual(["netWorth", "owe", "accounts"]);
  });

  it("puts the choice back and says so when it cannot be saved", async () => {
    const save = held();
    const { result } = renderHook(() => useYourYearParts());
    act(() => result.current.onChange("own", false));
    await act(async () => save.reject(new Error("offline")));
    expect(result.current.shown).toContain("own");
    expect(result.current.error).toBe("We could not save that choice. Try again.");
  });
});
