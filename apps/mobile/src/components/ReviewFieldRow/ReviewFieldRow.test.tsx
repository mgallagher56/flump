import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ReviewFieldRow } from "./ReviewFieldRow";
import type { ReviewFieldRowProps } from "./ReviewFieldRow";
import { reviewFieldRowStates } from "./ReviewFieldRow.states";

const draw = (props: ReviewFieldRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ReviewFieldRow {...props} />
    </ThemeProvider>,
  );

describe("ReviewFieldRow", () => {
  it("shows the field, what is saved now and what it becomes, read as one item", async () => {
    await draw(reviewFieldRowStates.edit);
    const row = screen.getByTestId("review-field");
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityLabel).toBe("Hours worked. Now: 3. After: 4.");
    expect(screen.getByText("Hours worked")).toBeOnTheScreen();
    expect(screen.getByText("3")).toBeOnTheScreen();
    expect(screen.getByText("4")).toBeOnTheScreen();
  });

  it("a new record has a Value and no Now", async () => {
    await draw(reviewFieldRowStates.add);
    expect(screen.getByTestId("review-field").props.accessibilityLabel).toBe(
      "Hourly rate. Value: £45.00.",
    );
    expect(screen.queryByText(/Now:/)).toBeNull();
  });

  it("a delete has a Now and no After", async () => {
    await draw(reviewFieldRowStates.remove);
    expect(screen.getByTestId("review-field").props.accessibilityLabel).toBe(
      "Work description. Now: Website changes.",
    );
    expect(screen.queryByText(/After:/)).toBeNull();
  });

  it("keeps the line breaks of a staged list of entries", async () => {
    await draw(reviewFieldRowStates.entries);
    expect(
      screen.getByText("5 April 2027: Website changes\n6 April 2027: Training day"),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(reviewFieldRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ReviewFieldRow {...props} />);
  });
});
