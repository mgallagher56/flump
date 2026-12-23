import { setDeviceNoun } from "@flump/copy/device";
import { VISIT_COUNT } from "@flump/copy/settings";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { VisitCountSetting } from "./VisitCountSetting";
import type { VisitCountSettingProps } from "./VisitCountSetting";
import { visitCountSettingStates } from "./VisitCountSetting.states";

async function show(props: Partial<VisitCountSettingProps> = {}) {
  const onChange = jest.fn();
  const onOpenLink = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <VisitCountSetting
        state="on"
        onChange={onChange}
        marketingOrigin="https://flump.example"
        onOpenLink={onOpenLink}
        {...props}
      />
    </ThemeProvider>,
  );
  return { onChange, onOpenLink };
}

const toggle = () => screen.getByRole("switch", { name: "Count my visits" });

describe("VisitCountSetting (privacy notice 0.11)", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => setDeviceNoun("phone"));

  it("on by default: a named switch, on, whose hint says what is counted and that the choice is this phone's", async () => {
    const { onChange } = await show();
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(toggle().props.accessibilityHint).toBe(
      "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this phone only.",
    );
    expect(screen.getByTestId("visit-count-status")).toHaveTextContent(
      "On. Your visits on this phone are counted.",
    );
    await userEvent.setup().press(toggle());
    // Switching it off asks for off = true.
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it("off: shows off, says so, and switching it on asks for off = false", async () => {
    const { onChange } = await show({ state: "off" });
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId("visit-count-status")).toHaveTextContent(
      "Off. Your visits on this phone are not counted.",
    );
    await userEvent.setup().press(toggle());
    expect(onChange.mock.calls).toEqual([[false]]);
  });

  it("unknown (the store cannot be read): shows off but cannot be pressed, and never says the person chose off", async () => {
    const { onChange } = await show({ state: "unknown" });
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(toggle().props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("visit-count-status")).toHaveTextContent(
      "Your choice cannot be read on this phone just now, so nothing is counted.",
    );
    expect(screen.queryByText(VISIT_COUNT.off)).toBeNull();
    await fireEvent.press(toggle());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("on iOS reads out the new status after a change (not on opening), and on Android leaves it to the live region", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    // The mock may already hold calls from earlier tests in this file.
    announce.mockClear();
    await onPlatform("ios", async () => {
      await show();
      expect(announce).not.toHaveBeenCalled();
      await userEvent.setup().press(toggle());
      // The parent has not changed `state` here, so the line still reads on; what matters is that
      // a change is read out. Rerendered as off, the off line is read.
      await screen.rerender(
        <ThemeProvider scheme="light">
          <VisitCountSetting
            state="off"
            onChange={() => undefined}
            marketingOrigin="https://flump.example"
          />
        </ThemeProvider>,
      );
    });
    expect(announce.mock.calls.at(-1)).toEqual(["Off. Your visits on this phone are not counted."]);
    announce.mockClear();
    await screen.unmount();
    await onPlatform("android", async () => {
      await show();
      await fireEvent.press(toggle());
    });
    expect(announce).not.toHaveBeenCalled();
    announce.mockRestore();
  });

  it("names the iPad on an iPad", async () => {
    setDeviceNoun("iPad");
    await show();
    expect(screen.getByTestId("visit-count-status")).toHaveTextContent(
      "On. Your visits on this iPad are counted.",
    );
    expect(VISIT_COUNT.hint).toMatch(/for this iPad only\.$/);
  });

  it("the link opens the cookies page's section on counting visits", async () => {
    const { onOpenLink } = await show();
    const link = screen.getByRole("link", { name: "How counting visits works" });
    await userEvent.setup().press(link);
    expect(onOpenLink.mock.calls).toEqual([
      ["https://flump.example/cookies?app=1#counting-visits"],
    ]);
  });

  it.each(Object.entries(visitCountSettingStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<VisitCountSetting {...props} />);
  });
});
