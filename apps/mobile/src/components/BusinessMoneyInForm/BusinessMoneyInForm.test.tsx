import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessMoneyInForm } from "./BusinessMoneyInForm";
import type { BusinessMoneyInFormProps } from "./BusinessMoneyInForm";
import { businessMoneyInFormStates as states } from "./BusinessMoneyInForm.states";

const f = (name: string) => screen.getByTestId(`business-money-in-form-${name}`);

async function show(over: Partial<BusinessMoneyInFormProps> = {}) {
  const props = {
    ...states.add,
    ...over,
    onSave: jest.fn(),
    onInvalid: jest.fn(),
  };
  const at = (next: Partial<BusinessMoneyInFormProps>) => (
    <ThemeProvider scheme="light">
      <BusinessMoneyInForm {...props} {...next} />
    </ThemeProvider>
  );
  await render(at({}));
  return { props, at, user: userEvent.setup() };
}

describe("BusinessMoneyInForm", () => {
  it("asks for a name and an amount, then saves today's sales", async () => {
    const { props, user } = await show();
    await user.press(f("submit"));
    expect(screen.getByText("Enter what it was for.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeOnTheScreen();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
    expect(props.onSave).not.toHaveBeenCalled();
    await user.type(f("name"), " App sales ");
    await user.type(f("amount"), "20.5");
    await user.press(f("submit"));
    expect(props.onSave).toHaveBeenCalledWith({
      name: "App sales",
      amount: 20.5,
      receivedOn: "2026-12-22",
      kind: "sales",
      notes: null,
    });
  });

  it("needs a full date, and can say the person put the money in", async () => {
    const { props, user } = await show(states.edit);
    await user.clear(f("date-day"));
    await user.press(f("submit"));
    expect(screen.getByText("Enter the full date it came in.")).toBeOnTheScreen();
    await user.type(f("date-day"), "9");
    await user.press(screen.getByRole("radio", { name: "Put in by an owner or director" }));
    await user.press(f("submit"));
    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onSave.mock.calls[0]?.[0]).toMatchObject({
      name: "App sales",
      amount: 200.2,
      receivedOn: "2026-12-09",
      kind: "owner",
    });
  });

  it.each(Object.entries<BusinessMoneyInFormProps>(states))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessMoneyInForm {...props} />);
    },
  );
});
