import { cleanup, render, screen, userEvent } from "@testing-library/react-native";
import { ACME } from "../../data/businessTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessCostForm } from "./BusinessCostForm";
import type { BusinessCostFormProps } from "./BusinessCostForm";
import { businessCostFormStates } from "./BusinessCostForm.states";

const f = (name: string) => `business-cost-form-${name}`;

async function show(over: Partial<BusinessCostFormProps> = {}) {
  const props = {
    ...businessCostFormStates.add,
    onSave: jest.fn(),
    onDelete: jest.fn(),
    onInvalid: jest.fn(),
    onCancel: jest.fn(),
    ...over,
  };
  await render(
    <ThemeProvider scheme="light">
      <BusinessCostForm {...props} />
    </ThemeProvider>,
  );
  return { props, user: userEvent.setup() };
}

describe("BusinessCostForm", () => {
  it("needs a name and an amount", async () => {
    const { props, user } = await show();
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter what it is.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeOnTheScreen();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("saves a monthly, active cost from a name and an amount", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("name")), " Domain ");
    await user.type(screen.getByTestId(f("amount")), "5");
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).toHaveBeenCalledWith({
      name: "Domain",
      paidTo: null,
      amount: 5,
      original: null,
      frequency: "monthly",
      status: "active",
      dueDate: null,
      sharePercent: null,
      notes: null,
    });
  });

  it("refuses half a date and a share of 100, and takes both empty", async () => {
    const { props, user } = await show({ cost: ACME.costs[2] });
    await user.type(screen.getByTestId(f("date-day")), "3");
    await user.type(screen.getByTestId(f("share")), "100");
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter a full date, or leave it empty.")).toBeOnTheScreen();
    expect(screen.getByText(/^Enter a whole number from 1 to 99/)).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    await user.press(screen.getByTestId(f("date-clear")));
    await user.clear(screen.getByTestId(f("share")));
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ dueDate: null, sharePercent: null }),
    );
  });

  it("opens an edit on what is saved, and saves it unchanged", async () => {
    for (const cost of ACME.costs) {
      const { id: _id, createdAt: _made, updatedAt: _version, ...fields } = cost;
      const { props, user } = await show({ cost });
      await user.press(screen.getByTestId(f("submit")));
      expect(props.onSave).toHaveBeenCalledWith(fields);
      await cleanup();
    }
  });

  it("offers delete only for a saved cost", async () => {
    await show();
    expect(screen.queryByTestId(f("delete"))).toBeNull();
    await cleanup();
    const { props, user } = await show({ cost: ACME.costs[0] });
    await user.press(screen.getByTestId(f("delete")));
    expect(props.onDelete).toHaveBeenCalled();
  });

  it.each(Object.entries(businessCostFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessCostForm {...props} />);
    },
  );
});
