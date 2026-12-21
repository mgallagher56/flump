import { renderHook } from "@testing-library/react-native";
import { useCountScreenViews } from "./useCountScreenViews";

const mockSegments = jest.fn<Array<string>, []>();
jest.mock("expo-router", () => ({ useSegments: () => mockSegments() }));

describe("useCountScreenViews", () => {
  it("counts each move to another screen once, by route name, never twice in a row", async () => {
    const count = jest.fn();
    mockSegments.mockReturnValue(["(app)", "(tabs)", "budget"]);
    const { rerender } = await renderHook(() => useCountScreenViews(count));
    await rerender({});
    mockSegments.mockReturnValue(["(app)", "accounts", "[id]"]);
    await rerender({});
    mockSegments.mockReturnValue(["(app)", "(tabs)", "budget"]);
    await rerender({});
    expect(count.mock.calls).toEqual([["/budget"], ["/accounts/:id"], ["/budget"]]);
  });

  it("never counts a development screen", async () => {
    const count = jest.fn();
    mockSegments.mockReturnValue(["(dev)", "gallery"]);
    await renderHook(() => useCountScreenViews(count));
    expect(count).not.toHaveBeenCalled();
  });
});
