import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PensionPaymentsCard } from "./PensionPaymentsCard";
import type { PensionPaymentsCardProps } from "./PensionPaymentsCard";
import { pensionPaymentsCardStates } from "./PensionPaymentsCard.states";

const ui = (props: PensionPaymentsCardProps) => (
  <ThemeProvider scheme="light">
    <PensionPaymentsCard {...props} />
  </ThemeProvider>
);

const row = (id: string) => screen.getByTestId(`pension-payments-figures-row-${id}`);

describe("PensionPaymentsCard", () => {
  it("reads what was paid, the top-up, the two together and the extra relief", async () => {
    await render(ui(pensionPaymentsCardStates.higherRate));
    expect(row("paid")).toHaveAccessibleName(/^You paid, £8,000/);
    expect(row("top-up")).toHaveAccessibleName(/^Basic rate top-up, £2,000/);
    expect(row("total")).toHaveAccessibleName(/^With the top-up, £10,000/);
    expect(row("extra-relief")).toHaveAccessibleName(/^Extra tax relief in this estimate, £1,946/);
  });

  it("says what the estimate counts when the payments are over the limit", async () => {
    await render(ui(pensionPaymentsCardStates.overTheLimit));
    expect(
      screen.getByText(/come to £30,000 with the top-up, and this estimate counts £20,000/),
    ).toBeOnTheScreen();
  });

  it("shows no relief without an estimate, and adds another payment", async () => {
    const onAdd = jest.fn();
    await render(ui({ ...pensionPaymentsCardStates.noEstimate, onAdd }));
    expect(screen.queryByTestId("pension-payments-figures-row-extra-relief")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("pension-payments-add"));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(pensionPaymentsCardStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<PensionPaymentsCard {...props} />);
    },
  );
});
