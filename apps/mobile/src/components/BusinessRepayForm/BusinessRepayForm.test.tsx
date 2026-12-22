import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessRepayForm } from "./BusinessRepayForm";
import { businessRepayFormStates } from "./BusinessRepayForm.states";

const f = (name: string) => screen.getByTestId(`business-repay-form-${name}`);

describe("BusinessRepayForm", () => {
  it("says what it marks, and needs a full date", async () => {
    const onSave = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <BusinessRepayForm {...businessRepayFormStates.default} onSave={onSave} />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    expect(f("owed")).toHaveTextContent("£108.20 for 2 payments");
    await user.clear(f("date-day"));
    await user.press(f("submit"));
    expect(screen.getByText("Enter the full date it paid you back.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(f("date-day"), "21");
    await user.press(f("submit"));
    expect(onSave).toHaveBeenCalledWith("2026-12-21");
  });

  it.each(Object.entries(businessRepayFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessRepayForm {...props} />);
    },
  );
});
