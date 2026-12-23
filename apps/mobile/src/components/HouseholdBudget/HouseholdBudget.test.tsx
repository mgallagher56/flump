import { HOUSEHOLD_SHARING } from "@flump/copy/household";
import { HOUSEHOLD_BUDGET, HOUSEHOLD_BUDGET_SHARING } from "@flump/copy/householdBudget";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HouseholdBudget } from "./HouseholdBudget";
import type { HouseholdBudgetProps } from "./HouseholdBudget";
import {
  GYM,
  householdBudgetStates,
  NO_RATES_EXAMPLE,
  NOTHING_SHARED,
  SIGNED_EXAMPLE,
} from "./HouseholdBudget.states";

const show = (props: HouseholdBudgetProps) =>
  render(
    <ThemeProvider scheme="light">
      <HouseholdBudget {...props} />
    </ThemeProvider>,
  );
const part = (name: string) => screen.getByTestId(`household-budget-${name}`);

describe("HouseholdBudget (E34 C5)", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows the signed example: the total, each category's lines and what it comes to", async () => {
    await show(householdBudgetStates.bothSharing);
    expect(within(part("total")).getByText("£1,970")).toBeOnTheScreen();
    expect(screen.getByText(HOUSEHOLD_BUDGET.totalJointNote)).toBeOnTheScreen();
    const housing = within(part("category-housing"));
    expect(housing.getByRole("header", { name: "Housing" })).toBeOnTheScreen();
    expect(housing.getByLabelText("Rent, £600.00, Joint · Added by you")).toBeOnTheScreen();
    expect(housing.getByLabelText("Rent, £600.00, Joint · Added by Sam")).toBeOnTheScreen();
    expect(housing.getByLabelText("Total a month, £1,200.00")).toBeOnTheScreen();
    const expenses = within(part("category-expenses"));
    expect(expenses.getByLabelText("Groceries, £390.00, Added by Sam")).toBeOnTheScreen();
    expect(expenses.getByLabelText("Total a month, £430.00")).toBeOnTheScreen();
    expect(screen.getAllByText(/Added by (you|Sam)$/)).toHaveLength(SIGNED_EXAMPLE.lines.length);
  });

  it("shows shared breathing room and what it counts", async () => {
    await show(householdBudgetStates.bothSharing);
    // 11,000 / 2,050 = 5.37, stored as 5.4 and read to the nearest half: 5.5 months.
    expect(screen.getByLabelText("Shared breathing room, About 5.5 months")).toBeOnTheScreen();
    expect(screen.getByLabelText("Money to draw on, £11,000.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Essential costs a month, £2,050.00")).toBeOnTheScreen();
    expect(part("breathing-note")).toHaveTextContent(
      `${HOUSEHOLD_BUDGET.breathingBasis} ${HOUSEHOLD_BUDGET.breathingJointNote}`,
    );
  });

  it("leaves the joint notes out when nothing joint counts, and says when a minimum is estimated", async () => {
    const { breathingRoom } = SIGNED_EXAMPLE;
    await show({
      ...householdBudgetStates.bothSharing,
      budget: {
        ...SIGNED_EXAMPLE,
        countsJointLines: false,
        breathingRoom: breathingRoom && {
          ...breathingRoom,
          countsJointItems: false,
          usesEstimatedMinimums: true,
        },
      },
    });
    expect(screen.getByText(HOUSEHOLD_BUDGET.totalNote)).toBeOnTheScreen();
    expect(part("breathing-note")).toHaveTextContent(
      `${HOUSEHOLD_BUDGET.breathingBasis} ${HOUSEHOLD_BUDGET.breathingEstimateNote}`,
    );
  });

  it.each(["essentials", "savings", "both"] as const)(
    "with no figure, names the kind missing (%s), never whose",
    async (missing) => {
      await show({
        ...householdBudgetStates.bothSharing,
        budget: { ...SIGNED_EXAMPLE, breathingRoom: null, breathingRoomMissing: missing },
      });
      expect(part("breathing-missing")).toHaveTextContent(
        HOUSEHOLD_BUDGET.breathingMissing[missing],
      );
      expect(screen.queryByTestId("household-budget-breathing-figures")).toBeNull();
    },
  );

  it("each of the person's own lines has a switch with what it would show", async () => {
    const onLineShareChange = jest.fn();
    await show({ ...householdBudgetStates.bothSharing, onLineShareChange });
    expect(screen.getByText(HOUSEHOLD_BUDGET_SHARING.hint)).toBeOnTheScreen();
    expect(screen.getAllByRole("switch")).toHaveLength(SIGNED_EXAMPLE.yours.length);
    const sharing = within(part("sharing"));
    expect(sharing.getByText("Housing, joint · £600.00 a month")).toBeOnTheScreen();
    expect(sharing.getByText("Bills · Not counted this month")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("switch", { name: "Share Gym" }));
    expect(onLineShareChange.mock.calls).toEqual([[GYM, false]]);
    await fireEvent.press(screen.getByRole("switch", { name: "Share Evening course" }));
    expect(onLineShareChange).toHaveBeenLastCalledWith(expect.any(String), true);
  });

  it("nothing shared: says so with no figure and no name, and the switches stay", async () => {
    await show(householdBudgetStates.nothingShared);
    expect(part("empty")).toBeOnTheScreen();
    expect(screen.queryByTestId("household-budget-total")).toBeNull();
    expect(screen.queryByTestId("household-budget-breathing")).toBeNull();
    expect(screen.queryByText(/Sam/)).toBeNull();
    expect(screen.getAllByRole("switch")).toHaveLength(NOTHING_SHARED.yours.length);
  });

  it.each(["failed", "unconfirmed"] as const)(
    "says how a save went wrong (%s)",
    async (failure) => {
      await show({ ...householdBudgetStates.bothSharing, shareFailed: failure });
      expect(part("share-error")).toHaveTextContent(HOUSEHOLD_SHARING[failure]);
    },
  );

  it("a failed read has Try again, and no figure, line or switch", async () => {
    const onRetry = jest.fn();
    await show({ ...householdBudgetStates.failed, onRetry });
    await fireEvent.press(part("retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("household-budget-total")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("with two currencies, a converted cost shows its original amount, the rate and its day", async () => {
    await show(householdBudgetStates.twoCurrencies);
    expect(part("conversion")).toHaveTextContent(
      "Converted amounts are approximate. €1 is £0.80, the rate for 23 Dec 2026.",
    );
    expect(screen.getByText("Joint · Added by Sam · Converted from €900.00")).toBeOnTheScreen();
    expect(screen.getAllByText(/Converted from/)).toHaveLength(1);
  });

  it("with no exchange rate, shows no figure and keeps every switch, each in its own currency", async () => {
    await show(householdBudgetStates.noRates);
    expect(part("no-rates")).toBeOnTheScreen();
    expect(screen.queryByTestId("household-budget-total")).toBeNull();
    expect(screen.queryByTestId("household-budget-empty")).toBeNull();
    expect(screen.getAllByRole("switch")).toHaveLength(NO_RATES_EXAMPLE.yours.length);
    expect(screen.getByText(/€40\.00 a month/)).toBeOnTheScreen();
  });
});
