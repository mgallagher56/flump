import { screen } from "@testing-library/react-native";
import { phoneReducesMotion, renderInMotion, styleNow } from "../../testing/motion";
import { FillBar } from "./FillBar";
import { fillBarStates } from "./FillBar.states";

afterEach(() => jest.restoreAllMocks());

describe("FillBar", () => {
  it("fills its track to the share, read as one progress bar", async () => {
    phoneReducesMotion(true);
    await renderInMotion(<FillBar {...fillBarStates.part} />);
    const bar = screen.getByRole("progressbar", { name: "Holiday" });
    expect(bar.props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 40,
      text: "£400 of £1,000 saved",
    });
    expect(styleNow("fill-bar-fill").transform).toEqual([{ scaleX: 0.4 }]);
  });

  it("never runs past its track", async () => {
    phoneReducesMotion(true);
    await renderInMotion(<FillBar percent={130} />);
    expect(styleNow("fill-bar-fill").transform).toEqual([{ scaleX: 1 }]);
  });

  it("is hidden from screen readers where words beside it say the same", async () => {
    await renderInMotion(<FillBar {...fillBarStates.steps} testID="line" />);
    expect(screen.queryByTestId("line")).toBeNull();
    expect(styleNow("line").height).toBe(6);
  });
});
