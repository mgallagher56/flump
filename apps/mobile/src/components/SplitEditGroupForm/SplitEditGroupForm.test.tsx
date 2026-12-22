import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SplitEditGroupForm } from "./SplitEditGroupForm";
import type { SplitEditGroupFormProps } from "./SplitEditGroupForm";
import { splitEditGroupFormStates } from "./SplitEditGroupForm.states";

const f = (name: string) => `split-edit-group-form-${name}`;

async function show(props: SplitEditGroupFormProps) {
  const onSave = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <SplitEditGroupForm {...props} onSave={onSave} />
    </ThemeProvider>,
  );
  return { onSave, user: userEvent.setup() };
}

describe("SplitEditGroupForm", () => {
  it("changes the name and, before any cost, the currency", async () => {
    const { onSave, user } = await show(splitEditGroupFormStates.noCostsYet);
    await user.press(screen.getByTestId(f("currency")));
    await user.press(screen.getByTestId(f("currency-option-EUR")));
    await user.press(screen.getByTestId(f("submit")));
    expect(onSave).toHaveBeenCalledWith({ name: "Lisbon", currency: "EUR" });
  });

  it("offers no currency once there are costs, and needs a name", async () => {
    const { onSave, user } = await show(splitEditGroupFormStates.withCosts);
    expect(screen.queryByTestId(f("currency"))).toBeNull();
    await user.clear(screen.getByTestId(f("name")));
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter a name for the group.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByTestId(f("name")), "Porto");
    await user.press(screen.getByTestId(f("submit")));
    expect(onSave).toHaveBeenCalledWith({ name: "Porto" });
  });

  it.each(Object.entries(splitEditGroupFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<SplitEditGroupForm {...props} />);
    },
  );
});
