import { render, screen, userEvent } from "@testing-library/react-native";
import { setDeviceNoun } from "../../copy/device";
import { VISIT_COUNT } from "../../copy/settings";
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
        off={false}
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
    const { onChange } = await show({ off: true });
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId("visit-count-status")).toHaveTextContent(
      "Off. Your visits on this phone are not counted.",
    );
    await userEvent.setup().press(toggle());
    expect(onChange.mock.calls).toEqual([[false]]);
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
    expect(onOpenLink.mock.calls).toEqual([["https://flump.example/cookies#counting-visits"]]);
  });

  it.each(Object.entries(visitCountSettingStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<VisitCountSetting {...props} />);
  });
});
