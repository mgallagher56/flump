import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DashRule } from "./DashRule";
import { dashRuleStates as states } from "./DashRule.states";

describe("DashRule", () => {
  it.each(Object.entries(states))("%s is hidden from screen readers", async (_name, props) => {
    await render(
      <ThemeProvider scheme="light">
        <DashRule {...props} testID="rule" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("rule")).toBeNull();
    const rule = screen.getByTestId("rule", { includeHiddenElements: true });
    expect(rule.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(rule.props.pointerEvents).toBe("none");
  });
});
