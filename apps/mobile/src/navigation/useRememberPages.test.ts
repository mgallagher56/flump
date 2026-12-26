import { renderHook } from "@testing-library/react-native";
import { usePathname } from "expo-router";
import { recentPages } from "./recentPages";
import { useRememberPages } from "./useRememberPages";

jest.mock("expo-router", () => ({ usePathname: jest.fn() }));

const openAt = (path: string) => jest.mocked(usePathname).mockReturnValue(path);

describe("useRememberPages", () => {
  it("keeps the last 12 pages, newest first and each once, and forgets them on leaving", async () => {
    openAt("/budget");
    const { rerender, unmount } = await renderHook(() => useRememberPages());
    for (const path of ["/pay", "/budget"]) {
      openAt(path);
      await rerender(undefined);
    }
    expect(recentPages()).toEqual(["/budget", "/pay"]);
    for (let i = 0; i < 20; i += 1) {
      openAt(`/page/${i}`);
      await rerender(undefined);
    }
    expect(recentPages()).toHaveLength(12);
    expect(recentPages()[0]).toBe("/page/19");
    await unmount();
    expect(recentPages()).toEqual([]);
  });
});
