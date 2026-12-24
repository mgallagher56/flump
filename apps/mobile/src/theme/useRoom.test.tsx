import { fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { View } from "react-native";
import type { ViewInstance } from "react-native";
import { Text } from "../components/Text/Text";
import { ThemeProvider } from "./ThemeProvider/ThemeProvider";
import { useRoom } from "./useRoom";

function Box({ held }: { held: boolean }) {
  const { ref, room, onLayout } = useRoom(held);
  return (
    <View ref={ref} onLayout={onLayout} testID="box">
      <Text>{room ? `${room.width} by ${room.height}` : "Not known"}</Text>
    </View>
  );
}

const laidOut = (width: number, height: number) =>
  fireEvent(screen.getByTestId("box"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });

const drawn = (held = false) => (
  <ThemeProvider scheme="light">
    <Box held={held} />
  </ThemeProvider>
);

const measure: ViewInstance["measure"] = (callback) => callback(0, 0, 565, 400, 0, 0);

describe("useRoom", () => {
  it("is the view's size once laid out, and not a size of nothing", async () => {
    await render(drawn());
    expect(screen.getByText("Not known")).toBeOnTheScreen();
    await laidOut(0, 0);
    expect(screen.getByText("Not known")).toBeOnTheScreen();
    await laidOut(565, 400);
    expect(screen.getByText("565 by 400")).toBeOnTheScreen();
  });

  it("is read as the view is laid out, with no wait for onLayout", async () => {
    const { result, rerender } = await renderHook(() => useRoom());
    result.current.ref.current = Object.assign(Object.create(null), { measure });
    await rerender(undefined);
    expect(result.current.room).toEqual({ width: 565, height: 400 });
  });

  it("leaves rounding alone", async () => {
    await render(drawn());
    await laidOut(565, 400);
    await laidOut(565.2, 400.3);
    expect(screen.getByText("565 by 400")).toBeOnTheScreen();
  });

  it("keeps the last size while held", async () => {
    await render(drawn());
    await laidOut(565, 400);
    await screen.rerender(drawn(true));
    await laidOut(565, 200);
    expect(screen.getByText("565 by 400")).toBeOnTheScreen();
  });
});
