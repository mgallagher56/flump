import { render, screen, userEvent } from "@testing-library/react-native";
import { TAX_RETURN } from "../../data/businessTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessDoneForm } from "./BusinessDoneForm";
import type { BusinessDoneFormProps } from "./BusinessDoneForm";
import { businessDoneFormStates as states } from "./BusinessDoneForm.states";

const f = (name: string) => screen.getByTestId(`business-done-form-${name}`);

async function show(over: Partial<BusinessDoneFormProps> = {}) {
  const props = {
    ...states.repeats,
    ...over,
    onSave: jest.fn(),
    onInvalid: jest.fn(),
  };
  const at = (next: Partial<BusinessDoneFormProps>) => (
    <ThemeProvider scheme="light">
      <BusinessDoneForm {...props} {...next} />
    </ThemeProvider>
  );
  await render(at({}));
  return { props, at, user: userEvent.setup() };
}

describe("BusinessDoneForm", () => {
  it("suggests the next date of one that repeats, and only takes a later one", async () => {
    const { props, user } = await show();
    expect(f("next-year").props.value).toBe("2027");
    await user.clear(f("next-year"));
    await user.press(f("submit"));
    expect(screen.getByText("Enter the full date it is next due.")).toBeOnTheScreen();
    await user.type(f("next-year"), "2026");
    await user.press(f("submit"));
    expect(screen.getByText("Enter a date after 20 Dec 2026.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    await user.clear(f("next-year"));
    await user.type(f("next-year"), "2028");
    await user.press(f("submit"));
    expect(props.onSave).toHaveBeenCalledWith({
      name: "Company Tax Return",
      dueOn: "2028-12-20",
      repeats: "yearly",
      doneOn: "2026-12-22",
      notes: null,
    });
  });

  it("sends what the deadline says now when it was changed somewhere else", async () => {
    const { props, at, user } = await show();
    const date = { ...TAX_RETURN, repeats: "quarterly" as const, notes: "Ask Sam" };
    await screen.rerender(at({ date }));
    await user.press(f("submit"));
    expect(props.onSave.mock.calls[0]?.[0]).toMatchObject({
      dueOn: "2027-03-20",
      repeats: "quarterly",
      notes: "Ask Sam",
    });
  });

  it("asks a one-off only when it was done, which is not a day ahead", async () => {
    const { props, user } = await show(states.once);
    expect(screen.queryByTestId("business-done-form-next")).toBeNull();
    await user.clear(f("date-day"));
    await user.type(f("date-day"), "23");
    await user.press(f("submit"));
    expect(screen.getByText("Enter today's date or an earlier one.")).toBeOnTheScreen();
    await user.clear(f("date-day"));
    await user.type(f("date-day"), "21");
    await user.press(f("submit"));
    expect(props.onSave.mock.calls).toEqual([
      [expect.objectContaining({ dueOn: "2026-11-01", doneOn: "2026-12-21" })],
    ]);
  });

  it.each(Object.entries<BusinessDoneFormProps>(states))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessDoneForm {...props} />);
    },
  );
});
