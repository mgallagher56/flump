import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessBalanceForm } from "./BusinessBalanceForm";
import type { BusinessBalanceFormProps } from "./BusinessBalanceForm";
import { businessBalanceFormStates as states } from "./BusinessBalanceForm.states";

const f = (name: string) => screen.getByTestId(`business-balance-form-${name}`);

async function show(over: Partial<BusinessBalanceFormProps> = {}) {
  const props = {
    ...states.add,
    ...over,
    onSave: jest.fn(),
    onInvalid: jest.fn(),
  };
  const at = (next: Partial<BusinessBalanceFormProps>) => (
    <ThemeProvider scheme="light">
      <BusinessBalanceForm {...props} {...next} />
    </ThemeProvider>
  );
  await render(at({}));
  return { props, at, user: userEvent.setup() };
}

describe("BusinessBalanceForm", () => {
  it("starts empty, takes a balance below zero and refuses a day ahead", async () => {
    const { props, user } = await show(states.update);
    await user.press(f("submit"));
    expect(screen.getByText("Enter the balance.")).toBeOnTheScreen();
    await user.type(f("amount"), "-20");
    await user.clear(f("date-day"));
    await user.type(f("date-day"), "23");
    await user.press(f("submit"));
    expect(screen.getByText("Enter today's date or an earlier one.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    await user.clear(f("date-day"));
    await user.press(f("submit"));
    expect(screen.getByText("Enter the full date of the balance.")).toBeOnTheScreen();
    await user.type(f("date-day"), "21");
    await user.press(f("submit"));
    expect(props.onSave).toHaveBeenCalledWith({ amount: -20, date: "2026-12-21" });
  });

  it("takes the balance off, only where there is one", async () => {
    const { props, user } = await show(states.update);
    await user.press(f("delete"));
    expect(props.onSave).toHaveBeenCalledWith(null);
    await screen.unmount();
    await show(states.add);
    expect(screen.queryByTestId("business-balance-form-delete")).toBeNull();
  });

  it.each(Object.entries<BusinessBalanceFormProps>(states))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessBalanceForm {...props} />);
    },
  );
});
