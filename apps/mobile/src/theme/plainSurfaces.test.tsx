import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, View } from "react-native";
import { stringProp } from "../testing/hostTree";
import { usePlainSurfaces } from "./plainSurfaces";

type Listener = (on: boolean) => void;
let listeners: Record<string, Array<Listener>>;
let removes: Array<jest.Mock>;

beforeEach(() => {
  // React Native's own Jest mocks are jest.fn()s already, so spying returns them: clear their calls.
  jest.clearAllMocks();
  listeners = {};
  removes = [];
  jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((name, listener) => {
    listeners[name] = [...(listeners[name] ?? []), listener];
    const remove = jest.fn();
    removes.push(remove);
    return { remove };
  });
});
afterEach(() => jest.restoreAllMocks());

function Surface({ id }: { id: number }) {
  const plain = usePlainSurfaces();
  return <View testID={`s${id}`} accessibilityLabel={plain ? "plain" : "grained"} />;
}
const many = (count: number) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <Surface key={i} id={i} />
    ))}
  </>
);
const labels = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    stringProp(screen.getByTestId(`s${i}`), "accessibilityLabel"),
  );

describe("usePlainSurfaces", () => {
  it("ten grained surfaces read each setting once and add one listener per setting (review S4)", async () => {
    await render(many(10));
    await act(async () => {});
    expect(AccessibilityInfo.isReduceTransparencyEnabled).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.isHighTextContrastEnabled).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.isDarkerSystemColorsEnabled).toHaveBeenCalledTimes(1);
    expect(Object.keys(listeners).sort()).toEqual([
      "darkerSystemColorsChanged",
      "highTextContrastChanged",
      "reduceTransparencyChanged",
    ]);
    expect(removes).toHaveLength(3);
    expect(labels(10)).toEqual(Array(10).fill("grained"));
  });

  it("starts plain until every setting has answered", async () => {
    jest
      .spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled")
      .mockReturnValue(new Promise(() => {}));
    await render(many(2));
    await act(async () => {});
    expect(labels(2)).toEqual(["plain", "plain"]);
  });

  it("a change reaches every surface at once", async () => {
    await render(many(3));
    await act(async () => {});
    await act(async () => {
      for (const listener of listeners.darkerSystemColorsChanged ?? []) {
        listener(true);
      }
    });
    expect(labels(3)).toEqual(["plain", "plain", "plain"]);
  });

  it("the last surface to go removes the listeners; the next to come reads again", async () => {
    const view = await render(many(4));
    await act(async () => {});
    for (const remove of removes) {
      expect(remove).not.toHaveBeenCalled();
    }
    await view.unmount();
    for (const remove of removes) {
      expect(remove).toHaveBeenCalledTimes(1);
    }
    await render(many(1));
    await act(async () => {});
    expect(AccessibilityInfo.isReduceTransparencyEnabled).toHaveBeenCalledTimes(2);
    expect(removes).toHaveLength(6);
  });
});
