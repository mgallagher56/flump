import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import {
  SafeAreaCornerAdaptedInsetsContext,
  SafeAreaInsetsContext,
} from "react-native-safe-area-context";
import type { EdgeInsets } from "react-native-safe-area-context";
import { useWindowControlsRoom } from "./windowControls";

const plain = { top: 32, right: 0, bottom: 10, left: 5 };

const roomWith = async (
  insets: EdgeInsets | null,
  adapted: { vertical: EdgeInsets; horizontal: EdgeInsets } | null,
) => {
  const { result } = await renderHook(() => useWindowControlsRoom(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SafeAreaInsetsContext.Provider value={insets}>
        <SafeAreaCornerAdaptedInsetsContext.Provider value={adapted}>
          {children}
        </SafeAreaCornerAdaptedInsetsContext.Provider>
      </SafeAreaInsetsContext.Provider>
    ),
  });
  return result.current;
};

describe("useWindowControlsRoom", () => {
  it("a resized iPad window: how far its buttons reach past the safe areas, down and across", async () => {
    // As an iPad mini reports it (21 December 2026), on a 5 point left safe area:
    // 75 - 32 = 43 down, 71 - 5 = 66 across.
    expect(
      await roomWith(plain, {
        vertical: { ...plain, top: 75 },
        horizontal: { ...plain, left: 71, right: 9.5 },
      }),
    ).toEqual({ top: 43, left: 66 });
  });

  it("none in a full-screen app, whose rounded corners reach in at the sides only", async () => {
    const horizontal = { ...plain, left: 14.5, right: 9.5 };
    expect(await roomWith(plain, { vertical: plain, horizontal })).toEqual({ top: 0, left: 0 });
  });

  it("none for something in a bottom corner, which the horizontal inset also counts", async () => {
    expect(await roomWith(plain, { vertical: plain, horizontal: { ...plain, left: 19 } })).toEqual({
      top: 0,
      left: 0,
    });
  });

  it("none for something in the top right corner, with a rounded corner on the left", async () => {
    expect(
      await roomWith(plain, {
        vertical: { ...plain, top: 75 },
        horizontal: { ...plain, left: 14.5, right: 66 },
      }),
    ).toEqual({ top: 0, left: 0 });
  });

  it("none where no provider tells the insets", async () => {
    expect(await roomWith(null, null)).toEqual({ top: 0, left: 0 });
    expect(await roomWith(plain, null)).toEqual({ top: 0, left: 0 });
  });
});
