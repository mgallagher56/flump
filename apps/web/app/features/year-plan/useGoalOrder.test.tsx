import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import { useGoalOrder } from "./useGoalOrder";

const profile: { goalOrder: Array<{ kind: string; id: string }> | null } = { goalOrder: null };
const updateProfile = vi.fn<(updates: unknown) => Promise<void>>();
vi.mock("~/hooks/useUserProfile", () => ({ useUserProfile: () => ({ profile, updateProfile }) }));

const CARD = { kind: "debt", id: "card" } as const;

beforeEach(() => {
  profile.goalOrder = null;
  updateProfile.mockReset().mockResolvedValue(undefined);
});

it("starts with nothing in the order", () => {
  expect(renderHook(() => useGoalOrder()).result.current.saved).toEqual([]);
});

it.each([
  [[CARD], [CARD]],
  [[], null],
])("saves %j as %j", async (order, sent) => {
  const { result } = renderHook(() => useGoalOrder());
  await act(async () => expect(await result.current.keep([...order])).toBe(true));
  expect(updateProfile).toHaveBeenCalledWith({ goalOrder: sent });
  expect(result.current).toMatchObject({ saving: false, problem: null });
});

it("tells a Plus refusal from a save that failed", async () => {
  const refusal = new BackendError("forbidden", "/user-profile", 403);
  refusal.code = "plus_required";
  updateProfile.mockRejectedValueOnce(refusal).mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() => useGoalOrder());
  await act(async () => expect(await result.current.keep([CARD])).toBe(false));
  expect(result.current.problem).toBe("plus");
  await act(async () => expect(await result.current.keep([CARD])).toBe(false));
  expect(result.current.problem).toBe("failed");
  act(() => result.current.clearProblem());
  expect(result.current.problem).toBeNull();
});
