import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { McpTokenForm } from "./McpTokenForm";
import { mcpTokenFormStates } from "./McpTokenForm.states";

describe("McpTokenForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("renders fields, staging switch and submits when name is non-empty", async () => {
    const onSubmit = jest.fn();
    const onChangeAllowStaging = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <McpTokenForm
          {...mcpTokenFormStates.ready}
          onChangeAllowStaging={onChangeAllowStaging}
          onSubmit={onSubmit}
        />
      </ThemeProvider>,
    );

    expect(screen.getByLabelText("Connection name")).toBeOnTheScreen();
    expect(screen.getByText("90 days (default)")).toBeOnTheScreen();

    const staging = screen.getByRole("switch", {
      name: "Let this connection propose changes for you to review",
    });
    expect(staging.props.accessibilityState).toMatchObject({ checked: false });
    // The hint says nothing is saved without the user, and that deletes need their own confirm.
    expect(
      screen.getByText(
        "The assistant can propose adding, changing and deleting your records. Nothing is saved until you review the changes and save them in Flump. You confirm any delete yourself. Off by default.",
      ),
    ).toBeOnTheScreen();

    const user = userEvent.setup();
    await user.press(staging);
    expect(onChangeAllowStaging).toHaveBeenCalledWith(true);

    await user.press(screen.getByRole("button", { name: "Create token" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("disables submit when the connection name is blank", async () => {
    const onSubmit = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <McpTokenForm {...mcpTokenFormStates.emptyName} onSubmit={onSubmit} />
      </ThemeProvider>,
    );

    const submit = screen.getByRole("button", { name: "Create token" });
    expect(submit.props.accessibilityState).toMatchObject({ disabled: true });
    await userEvent.setup().press(submit);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("marks Create token busy and cancels when Cancel is pressed", async () => {
    const onCancel = jest.fn();
    await render(
      <ThemeProvider scheme="dark">
        <McpTokenForm {...mcpTokenFormStates.ready} onCancel={onCancel} />
      </ThemeProvider>,
    );

    await userEvent.setup().press(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    await render(
      <ThemeProvider scheme="dark">
        <McpTokenForm {...mcpTokenFormStates.creating} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Create token" }).props.accessibilityState,
    ).toMatchObject({
      busy: true,
      disabled: true,
    });
  });

  it.each(Object.entries(mcpTokenFormStates))("holds at 200%% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<McpTokenForm {...props} />);
  });
});
