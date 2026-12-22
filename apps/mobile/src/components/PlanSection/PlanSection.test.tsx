import { render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanSection } from "./PlanSection";
import type { PlanSectionProps } from "./PlanSection";
import { planSectionStates as states } from "./PlanSection.states";

async function show(props: PlanSectionProps) {
  await render(
    <ThemeProvider scheme="light">
      <PlanSection {...props} />
    </ThemeProvider>,
  );
}

describe("PlanSection", () => {
  it("names the free plan Flump, with web's title and description and no line under it", async () => {
    await show(states.free);
    expect(screen.getByRole("header", { name: "Your plan" })).toBeOnTheScreen();
    expect(screen.getByText("The plan your account is on.")).toBeOnTheScreen();
    expect(screen.getByTestId("plan-name")).toHaveTextContent("Flump");
    expect(screen.queryByTestId("plan-status")).toBeNull();
  });

  // The grant ends 23:30 UTC on 31 March, 00:30 on 1 April in London (BST): the UK calendar date.
  it.each([
    ["monthly", "Paid until 16 January 2027"],
    ["noEndDate", "No end date"],
    ["grant", "Until 1 April 2027"],
  ] as const)("names Flump Plus on a %s plan with the line %s", async (state, line) => {
    await show(states[state]);
    expect(screen.getByTestId("plan-name")).toHaveTextContent("Flump Plus");
    expect(screen.getByTestId("plan-status")).toHaveTextContent(line);
  });

  it.each([
    ["loading", "Loading your plan…"],
    ["offline", "Seeing your plan needs a connection."],
    ["unavailable", "We could not load your plan. Try again later."],
  ] as const)("while %s shows a quiet line and never a plan name", async (state, line) => {
    await show(states[state]);
    expect(screen.getByTestId(`plan-${state}`)).toHaveTextContent(line);
    expect(screen.queryByTestId("plan-name")).toBeNull();
  });

  it("draws the action slot under a read plan, given that plan", async () => {
    const action = jest.fn(() => <View testID="slot" />);
    await show({ ...states.free, action });
    expect(screen.getByTestId("slot")).toBeOnTheScreen();
    expect(action).toHaveBeenCalledWith({ plus: false, until: null, source: null, shared: false });
  });

  it("leaves the action slot out while the plan is not known", async () => {
    await show({ ...states.loading, action: () => <View testID="slot" /> });
    expect(screen.queryByTestId("slot")).toBeNull();
  });
});
