import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import type { ReactNode } from "react";
import { Platform, TextInput } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Screen } from "./Screen";

let mockPull: (() => void) | undefined;

jest.mock("react-native/Libraries/Components/ScrollView/ScrollView", () =>
  jest.requireActual<object>("react-native/Libraries/Components/ScrollView/ScrollView"),
);
jest.mock("react-native/Libraries/Components/RefreshControl/RefreshControl", () => ({
  __esModule: true,
  default: ({ children, onRefresh }: { children?: ReactNode; onRefresh: () => void }) => {
    mockPull = onRefresh;
    return children ?? null;
  },
}));

function Field() {
  const [words, setWords] = useState("");
  return <TextInput testID="field" value={words} onChangeText={setWords} />;
}

const page = (onRefresh: () => Promise<void>, refreshPaused: boolean) => (
  <ThemeProvider scheme="light">
    <Screen onRefresh={onRefresh} refreshPaused={refreshPaused}>
      <Field />
    </Screen>
  </ThemeProvider>
);

describe("Screen, with the phone's own scroll view", () => {
  it.each(["android", "ios"] as const)(
    "keeps what was typed on %s as pull to refresh is paused and comes back",
    async (os) => {
      jest.replaceProperty(Platform, "OS", os);
      const onRefresh = jest.fn(async () => undefined);
      const { rerender } = await render(page(onRefresh, false));
      await fireEvent.changeText(screen.getByTestId("field"), "Domain");

      await rerender(page(onRefresh, true));
      expect(screen.getByDisplayValue("Domain")).toBeOnTheScreen();
      await act(async () => mockPull?.());
      expect(onRefresh).not.toHaveBeenCalled();

      await rerender(page(onRefresh, false));
      expect(screen.getByDisplayValue("Domain")).toBeOnTheScreen();
      await act(async () => mockPull?.());
      expect(onRefresh).toHaveBeenCalledTimes(1);
    },
  );
});
