import { DEFAULT_CURRENCY } from "@flump/format";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SplitNewGroupForm } from "./SplitNewGroupForm";
import { splitNewGroupFormStates } from "./SplitNewGroupForm.states";

const f = (name: string) => `split-new-group-form-${name}`;

async function show(yourName = "Sam") {
  let n = 0;
  const props = {
    ...splitNewGroupFormStates.named,
    yourName,
    makeId: () => {
      n += 1;
      return `id-${n}`;
    },
    onCreate: jest.fn(),
    onInvalid: jest.fn(),
  };
  await render(
    <ThemeProvider scheme="light">
      <SplitNewGroupForm {...props} />
    </ThemeProvider>,
  );
  return { props, user: userEvent.setup() };
}

describe("SplitNewGroupForm", () => {
  it("makes a group of everyone named, leaving out the empty boxes", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("name")), " Lisbon ");
    await user.press(screen.getByTestId(f("add-person")));
    await user.type(screen.getByTestId(f("person-2")), "Priya");
    await user.type(screen.getByTestId(f("person-4")), " Tom ");
    await user.press(screen.getByTestId(f("submit")));
    // The ids are made in order: the group, the reader, two boxes, then the one added.
    const group = {
      id: "id-1",
      name: "Lisbon",
      currency: DEFAULT_CURRENCY,
      me: { id: "id-2", name: "Sam" },
      people: [
        { id: "id-3", name: "Priya" },
        { id: "id-5", name: "Tom" },
      ],
    };
    expect(props.onCreate).toHaveBeenLastCalledWith(group);
    // Pressed again after a lost answer, it is the same group and not a second one.
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onCreate).toHaveBeenLastCalledWith(group);
  });

  it("asks for a group name and the reader's own, and sends nothing without them", async () => {
    const { props, user } = await show("");
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter a name for the group.")).toBeOnTheScreen();
    expect(screen.getByText("Enter your name.")).toBeOnTheScreen();
    expect(props.onCreate).not.toHaveBeenCalled();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(splitNewGroupFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<SplitNewGroupForm {...props} />);
    },
  );
});
