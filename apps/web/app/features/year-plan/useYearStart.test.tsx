import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { useYearStart } from "./useYearStart";

const saved: { yearStartMonth: number | null } = { yearStartMonth: null };
const updateProfile = vi.fn<(updates: { yearStartMonth: number | null }) => Promise<void>>();
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({ profile: saved, updateProfile }),
}));

beforeEach(() => {
  saved.yearStartMonth = null;
  updateProfile.mockReset();
});

it("shows the choice at once and saves it", async () => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  updateProfile.mockReturnValueOnce(promise);
  const { result } = renderHook(() => useYearStart());
  act(() => result.current.onChange(4));
  expect(result.current.month).toBe(4);
  expect(updateProfile).toHaveBeenCalledWith({ yearStartMonth: 4 });
  saved.yearStartMonth = 4;
  await act(async () => resolve(undefined));
  expect(result.current.month).toBe(4);
});

it("goes back to the next 12 months while that is being saved", () => {
  saved.yearStartMonth = 4;
  updateProfile.mockReturnValueOnce(Promise.withResolvers<undefined>().promise);
  const { result } = renderHook(() => useYearStart());
  act(() => result.current.onChange(null));
  expect(result.current.month).toBeNull();
});

it("puts the choice back and says so when it cannot be saved", async () => {
  updateProfile.mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() => useYearStart());
  await act(async () => result.current.onChange(4));
  expect(result.current.month).toBeNull();
  expect(result.current.error).toBe("We could not save that choice. Try again.");
});

it("keeps the later of two choices when the first fails", async () => {
  const first = Promise.withResolvers<undefined>();
  updateProfile.mockReturnValueOnce(first.promise);
  updateProfile.mockReturnValueOnce(Promise.withResolvers<undefined>().promise);
  const { result } = renderHook(() => useYearStart());
  act(() => result.current.onChange(4));
  act(() => result.current.onChange(9));
  await act(async () => first.reject(new Error("offline")));
  expect(result.current.month).toBe(9);
  expect(result.current.error).toBeNull();
});
