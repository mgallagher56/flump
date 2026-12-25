import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { TAX_RETURN, VAT_DONE } from "../../data/businessTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessDateForm } from "./BusinessDateForm";
import type { BusinessDateFormProps } from "./BusinessDateForm";
import { businessDateFormStates as states } from "./BusinessDateForm.states";

const f = (name: string) => screen.getByTestId(`business-date-form-${name}`);

async function show(over: Partial<BusinessDateFormProps> = {}) {
  const props = {
    ...states.add,
    ...over,
    onSave: jest.fn(),
    onInvalid: jest.fn(),
  };
  const at = (next: Partial<BusinessDateFormProps>) => (
    <ThemeProvider scheme="light">
      <BusinessDateForm {...props} {...next} />
    </ThemeProvider>
  );
  await render(at({}));
  return { props, at, user: userEvent.setup() };
}

describe("BusinessDateForm", () => {
  it("starts from a common date, with its GOV.UK page, and never says when it is due", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { props, user } = await show(states.common);
    expect(f("name").props.value).toBe("Confirmation statement");
    await user.press(f("link"));
    expect(openURL.mock.calls[0]?.[0]).toMatch(/^https:\/\/www\.gov\.uk\//);
    await user.press(f("submit"));
    expect(screen.getByText("Enter the full date it is due.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    await user.type(f("due-day"), "4");
    await user.type(f("due-month"), "1");
    await user.type(f("due-year"), "2027");
    await user.press(f("submit"));
    expect(props.onSave).toHaveBeenCalledWith({
      name: "Confirmation statement",
      dueOn: "2027-01-04",
      repeats: "yearly",
      doneOn: null,
      notes: null,
    });
  });

  it("puts a one-off that was done back by emptying its day", async () => {
    const { props, user } = await show(states.doneOnce);
    await user.clear(f("done-day"));
    await user.press(f("submit"));
    expect(props.onSave).not.toHaveBeenCalled();
    await user.press(f("done-clear"));
    await user.press(f("submit"));
    expect(props.onSave.mock.calls[0]?.[0]).toMatchObject({ doneOn: null, repeats: "never" });
  });

  it("drops a typed done day once the saved one changed somewhere else", async () => {
    const { props, at, user } = await show(states.doneOnce);
    await user.clear(f("done-day"));
    await user.type(f("done-day"), "30");
    await screen.rerender(at({ date: { ...VAT_DONE, doneOn: "2026-10-15" } }));
    expect(f("done-day").props.value).toBe("15");
    await user.press(f("submit"));
    expect(props.onSave.mock.lastCall?.[0]).toMatchObject({ doneOn: "2026-10-15" });
    await user.clear(f("done-day"));
    await user.type(f("done-day"), "30");
    await screen.rerender(at({ date: { ...VAT_DONE, doneOn: null } }));
    expect(screen.queryByTestId("business-date-form-done")).toBeNull();
    await user.press(f("submit"));
    expect(props.onSave.mock.lastCall?.[0]).toMatchObject({ doneOn: null });
  });

  it("keeps the last day one that repeats was done, as it is saved now", async () => {
    const { props, at, user } = await show(states.edit);
    expect(screen.queryByTestId("business-date-form-done")).toBeNull();
    await screen.rerender(at({ date: { ...TAX_RETURN, doneOn: "2026-12-21" } }));
    await user.press(f("submit"));
    expect(props.onSave.mock.calls[0]?.[0]).toMatchObject({ doneOn: "2026-12-21" });
  });

  it.each(Object.entries<BusinessDateFormProps>(states))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessDateForm {...props} />);
    },
  );
});
