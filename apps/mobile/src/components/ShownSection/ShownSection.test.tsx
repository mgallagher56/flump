import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { ShownSection } from "./ShownSection";

const layout = (y: number) => ({
  nativeEvent: { layout: { x: 0, y, width: 390, height: 300 } },
});
const section = (request: string | undefined, onShowAt: (y: number) => void) => (
  <ShownSection request={request} onShowAt={onShowAt} testID="section">
    <Text>Goals</Text>
  </ShownSection>
);

describe("ShownSection", () => {
  it("asks for nothing when no link wants it", async () => {
    const onShowAt = jest.fn();
    await render(section(undefined, onShowAt));
    await fireEvent(screen.getByTestId("section"), "layout", layout(640));
    expect(onShowAt).not.toHaveBeenCalled();
  });

  it("says where it is once it is laid out, and at once for a later request", async () => {
    const onShowAt = jest.fn();
    const { rerender } = await render(section("goals", onShowAt));
    await fireEvent(screen.getByTestId("section"), "layout", layout(640));
    expect(onShowAt.mock.calls).toEqual([[640]]);
    await rerender(section("goals-again", onShowAt));
    await fireEvent(screen.getByTestId("section-request"), "layout", layout(0));
    expect(onShowAt.mock.calls).toEqual([[640], [640]]);
  });
});
