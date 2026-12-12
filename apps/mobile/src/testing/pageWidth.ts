/**
 * Tests only: laying a screen out at a tablet width (tablet plan, piece 3).
 */
import { act, fireEvent, screen } from "@testing-library/react-native";

/** Lays the screen with this test id out at a width, as the tablet does on first draw or a turn. */
export function layOutScreen(testID: string, width: number): Promise<void> {
  return act(async () => {
    await fireEvent(screen.getByTestId(testID), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });
}
