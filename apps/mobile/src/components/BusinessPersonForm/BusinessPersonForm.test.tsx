import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessPersonForm } from "./BusinessPersonForm";
import type { BusinessPersonFormProps } from "./BusinessPersonForm";
import { businessPersonFormStates } from "./BusinessPersonForm.states";

const f = (name: string) => screen.getByTestId(`business-person-form-${name}`);

async function show(over: Partial<BusinessPersonFormProps> = {}) {
  const props = {
    ...businessPersonFormStates.add,
    onSave: jest.fn(),
    onDelete: jest.fn(),
    ...over,
  };
  await render(
    <ThemeProvider scheme="light">
      <BusinessPersonForm {...props} />
    </ThemeProvider>,
  );
  return { props, user: userEvent.setup() };
}

describe("BusinessPersonForm", () => {
  it("needs a name, and says what the role chosen can do", async () => {
    const { props, user } = await show();
    await user.press(f("submit"));
    expect(screen.getByText("Enter a name.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    expect(f("role-hint")).toHaveTextContent(/rename the business/);
    await user.type(f("name"), " Lee ");
    await user.press(screen.getByRole("radio", { name: "Bookkeeper" }));
    expect(f("role-hint")).toHaveTextContent("They can see and change every record.");
    await user.press(f("submit"));
    expect(props.onSave).toHaveBeenCalledWith({ name: "Lee", role: "bookkeeper" });
  });

  it("starts from the person saved, who can be removed", async () => {
    const { props, user } = await show({ person: businessPersonFormStates.edit.person });
    expect(f("name").props.value).toBe("Sam");
    await user.press(f("delete"));
    expect(props.onDelete).toHaveBeenCalledTimes(1);
  });

  it("keeps the form with no connection, and does not send it", async () => {
    const { props, user } = await show({ offline: true });
    await user.type(f("name"), "Lee");
    await user.press(f("submit"));
    expect(f("offline")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it.each(Object.entries(businessPersonFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessPersonForm {...props} />);
    },
  );
});
