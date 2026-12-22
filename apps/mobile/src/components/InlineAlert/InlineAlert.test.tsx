import { dark, light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { notificationAsync } from "expo-haptics";
import { AccessibilityInfo, Platform } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InlineAlert } from "./InlineAlert";
import { inlineAlertStates } from "./InlineAlert.states";

const boxOf = () => viewStyle(screen.getByRole("alert").props.style);
const textOf = (message: string) => textStyle(screen.getByText(message).props.style);

/** The announcement spy, with nothing from earlier tests. */
function announced() {
  const spy = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  spy.mockClear();
  return spy;
}

const wentWrong = (tone: "danger" | "info") => (
  <ThemeProvider scheme="light">
    <InlineAlert message="Went wrong." tone={tone} />
  </ThemeProvider>
);

describe("InlineAlert", () => {
  it("gives the error haptic once for a problem, and none for a notice", async () => {
    jest.mocked(notificationAsync).mockClear();
    const view = await render(wentWrong("info"));
    expect(notificationAsync).not.toHaveBeenCalled();
    await view.rerender(wentWrong("danger"));
    await view.rerender(wentWrong("danger"));
    expect(jest.mocked(notificationAsync).mock.calls).toEqual([["error"]]);
    await view.rerender(
      <ThemeProvider scheme="light">
        <InlineAlert message="Another." haptic={false} />
      </ThemeProvider>,
    );
    expect(notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("is an alert that screen readers announce, with the message as its words", async () => {
    await render(
      <ThemeProvider scheme="light">
        <InlineAlert message="Sign-in did not finish. Try again." />
      </ThemeProvider>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByText("Sign-in did not finish. Try again.")).toBeOnTheScreen();
  });

  describe("read out on iOS, where a live region is not", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("on iOS: once when it appears, and again when the message changes", async () => {
      jest.replaceProperty(Platform, "OS", "ios");
      const announce = announced();
      const view = await render(
        <ThemeProvider scheme="light">
          <InlineAlert message="Went wrong." />
        </ThemeProvider>,
      );
      expect(announce.mock.calls).toEqual([["Went wrong."]]);
      await view.rerender(
        <ThemeProvider scheme="light">
          <InlineAlert message="Went wrong." />
        </ThemeProvider>,
      );
      expect(announce).toHaveBeenCalledTimes(1);
      await view.rerender(
        <ThemeProvider scheme="light">
          <InlineAlert message="Still wrong." />
        </ThemeProvider>,
      );
      expect(announce.mock.calls).toEqual([["Went wrong."], ["Still wrong."]]);
    });

    it("on Android the live region reads it, so nothing is announced", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const announce = announced();
      await render(
        <ThemeProvider scheme="light">
          <InlineAlert message="Went wrong." />
        </ThemeProvider>,
      );
      expect(announce).not.toHaveBeenCalled();
    });

    it("not when the caller reads it out itself", async () => {
      jest.replaceProperty(Platform, "OS", "ios");
      const announce = announced();
      await render(
        <ThemeProvider scheme="light">
          <InlineAlert message="Went wrong." announce={false} />
        </ThemeProvider>,
      );
      expect(announce).not.toHaveBeenCalled();
    });
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("danger uses the danger tokens in %s", async (scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <InlineAlert message="Went wrong." />
      </ThemeProvider>,
    );
    expect(boxOf().backgroundColor).toBe(tokens.colors["status.danger.bg"]);
    expect(boxOf().borderColor).toBe(tokens.colors["status.danger.border"]);
    expect(textOf("Went wrong.").color).toBe(tokens.colors["status.danger.text"]);
  });

  it("info uses the info surface and ordinary text, not red", async () => {
    await render(
      <ThemeProvider scheme="light">
        <InlineAlert tone="info" message="A notice." />
      </ThemeProvider>,
    );
    expect(boxOf().backgroundColor).toBe(light.colors["status.info.bg"]);
    expect(boxOf().borderColor).toBe(light.colors["status.info.border"]);
    expect(textOf("A notice.").color).toBe(light.colors["text.primary"]);
  });

  it.each(Object.entries(inlineAlertStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<InlineAlert {...props} />);
  });
});
