import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessNameForm } from "./BusinessNameForm";
import type { BusinessNameFormProps } from "./BusinessNameForm";
import { businessNameFormStates } from "./BusinessNameForm.states";

const f = (name: string) => `business-name-form-${name}`;

async function show(over: Partial<BusinessNameFormProps> = {}) {
  const props = { ...businessNameFormStates.add, onSave: jest.fn(), onCancel: jest.fn(), ...over };
  await render(
    <ThemeProvider scheme="light">
      <BusinessNameForm {...props} />
    </ThemeProvider>,
  );
  return { props, user: userEvent.setup() };
}

describe("BusinessNameForm", () => {
  it("asks for a name before it saves, and saves it without the spaces around it", async () => {
    const { props, user } = await show();
    expect(screen.getByRole("header", { name: "Name your business" })).toBeOnTheScreen();
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter a name for the business.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    await user.type(screen.getByTestId(f("name")), " Acme Ltd ");
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).toHaveBeenCalledWith("Acme Ltd");
  });

  it("starts a rename from the saved name", async () => {
    await show(businessNameFormStates.edit);
    expect(screen.getByRole("header", { name: "Edit business name" })).toBeOnTheScreen();
    expect(screen.getByTestId(f("name")).props.value).toBe("Acme Ltd");
  });

  it("asks the owner for their own name", async () => {
    const { props, user } = await show({ of: "owner" });
    expect(screen.getByRole("header", { name: "Your name in the business" })).toBeOnTheScreen();
    await user.type(screen.getByTestId("owner-name-form-name"), "Alex");
    await user.press(screen.getByTestId("owner-name-form-submit"));
    expect(props.onSave).toHaveBeenCalledWith("Alex");
  });

  it("keeps the form with no connection, and does not send it", async () => {
    const { props, user } = await show({ name: "Acme", offline: true });
    expect(screen.getByTestId(f("offline"))).toBeOnTheScreen();
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it.each(Object.entries(businessNameFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessNameForm {...props} />);
    },
  );
});
