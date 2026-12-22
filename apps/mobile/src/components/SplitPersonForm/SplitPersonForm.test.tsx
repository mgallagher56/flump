import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SplitPersonForm } from "./SplitPersonForm";
import type { SplitPersonFormProps } from "./SplitPersonForm";
import { splitPersonFormStates } from "./SplitPersonForm.states";

const f = (name: string) => `split-person-form-${name}`;

async function show(props: SplitPersonFormProps) {
  const onSave = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <SplitPersonForm {...props} onSave={onSave} />
    </ThemeProvider>,
  );
  return { onSave, user: userEvent.setup() };
}

describe("SplitPersonForm", () => {
  it("adds somebody by name, trimmed, and asks for one when there is none", async () => {
    const { onSave, user } = await show(splitPersonFormStates.add);
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter a name.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByTestId(f("name")), " Ana ");
    await user.press(screen.getByTestId(f("submit")));
    expect(onSave).toHaveBeenCalledWith({ name: "Ana" });
    expect(screen.queryByTestId(f("left"))).toBeNull();
    expect(screen.queryByTestId(f("remove"))).toBeNull();
  });

  it("marks that somebody has left, and offers to remove who is in nothing", async () => {
    const onRemove = jest.fn();
    const { onSave, user } = await show({ ...splitPersonFormStates.edit, onRemove });
    await user.press(screen.getByTestId(f("left")));
    await user.press(screen.getByTestId(f("submit")));
    expect(onSave).toHaveBeenCalledWith({ name: "Priya", hasLeft: true });
    await user.press(screen.getByTestId(f("remove")));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("changes only the reader's own name: they leave with Leave group", async () => {
    const { onSave, user } = await show({ ...splitPersonFormStates.you, canRemove: false });
    expect(screen.queryByTestId(f("left"))).toBeNull();
    await user.press(screen.getByTestId(f("submit")));
    expect(onSave).toHaveBeenCalledWith({ name: "Sam" });
  });

  it.each(Object.entries(splitPersonFormStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<SplitPersonForm {...props} />);
  });
});
