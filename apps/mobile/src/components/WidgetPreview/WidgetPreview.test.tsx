import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WidgetPreview } from "./WidgetPreview";
import type { WidgetPreviewProps } from "./WidgetPreview";
import { widgetPreviewStates } from "./WidgetPreview.states";

const draw = (props: WidgetPreviewProps) =>
  render(
    <ThemeProvider scheme="light">
      <WidgetPreview {...props} />
    </ThemeProvider>,
  );

describe("WidgetPreview", () => {
  it.each(Object.entries(widgetPreviewStates))(
    "%s is one picture whose name says every word",
    async (_name, props) => {
      await draw(props);
      const picture = screen.getByRole("image");
      const { title, value, foot } = props.view;
      for (const word of [props.name, title, value, foot]) {
        expect(picture.props.accessibilityLabel).toEqual(expect.stringContaining(word));
      }
      expect(screen.queryByRole("button")).toBeNull();
    },
  );

  it.each(Object.entries(widgetPreviewStates))(
    "%s holds at double text size",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<WidgetPreview {...props} />);
    },
  );

  it("draws the bar only for a goal with an amount to reach", async () => {
    const { name, view } = widgetPreviewStates.savingsGoal;
    await draw({ name, view });
    expect(screen.getByTestId("widget-preview-fill")).toHaveStyle({ width: "64%" });
    await draw({ name, view: { ...view, percent: -1 } });
    expect(screen.queryByTestId("widget-preview-fill")).toBeNull();
  });
});
