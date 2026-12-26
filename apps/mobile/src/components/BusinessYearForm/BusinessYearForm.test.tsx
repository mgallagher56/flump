import { EXPORT, WEB_EXPORT } from "@flump/copy/accountData";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessYearForm } from "./BusinessYearForm";
import type { BusinessYearFormProps } from "./BusinessYearForm";
import { businessYearFormStates as states } from "./BusinessYearForm.states";

const f = (name: string) => screen.getByTestId(`business-year-form-${name}`);
const line = (name: string) => String(f(name).props.accessibilityLabel);

async function show(over: Partial<BusinessYearFormProps> = {}) {
  const props = { ...states.ready, ...over, onDownload: jest.fn(), onInvalid: jest.fn() };
  const at = (next: Partial<BusinessYearFormProps>) => (
    <ThemeProvider scheme="light">
      <BusinessYearForm {...props} {...next} />
    </ThemeProvider>
  );
  await render(at({}));
  return { props, at, user: userEvent.setup() };
}

describe("BusinessYearForm", () => {
  it("starts with the last twelve whole months and says what the file will hold", async () => {
    const { props, user } = await show();
    // 20 and 13 November: 103.40 and 60% of 180 = 211.40. The second was paid back.
    expect(line("payments")).toBe("Payments, 2");
    expect(line("paid")).toBe("The business's part of what was paid, £211.40");
    expect(line("sales")).toBe("Sales, £0.00");
    expect(line("owed")).toBe("Owed to you on the last day, £103.40");
    await user.press(f("submit"));
    expect(props.onDownload).toHaveBeenCalledWith({ from: "2025-12-01", to: "2026-11-30" });
  });

  it("refuses days it cannot make a file for", async () => {
    const { props, user } = await show();
    await user.clear(f("to-year"));
    await user.type(f("to-year"), "2024");
    await user.press(f("submit"));
    expect(screen.getByText("Enter a day that is not before the first one.")).toBeOnTheScreen();
    await user.clear(f("from-day"));
    expect(screen.getByText("Enter the full date of the first day.")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-year-form-payments")).toBeNull();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
    expect(props.onDownload).not.toHaveBeenCalled();
  });

  it.each([
    ["shared", EXPORT.shared],
    ["rateLimited", WEB_EXPORT.rateLimited],
    ["failed", WEB_EXPORT.failed],
  ] as const)("says what became of the file, until the days change: %s", async (state, text) => {
    const { at, user } = await show();
    await user.press(f("submit"));
    const asked = { from: "2025-12-01", to: "2026-11-30" };
    await screen.rerender(at({ state: "pending", asked }));
    expect(screen.getByRole("button", { name: "Preparing your file" })).toBeBusy();
    expect(f("to-day")).toBeDisabled();
    await screen.rerender(at({ state, asked }));
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    await user.clear(f("to-day"));
    expect(screen.queryByTestId("business-year-form-outcome")).toBeNull();
  });

  it("opens again on the days of a file being made, and says nothing of one for other days", async () => {
    await show(states.preparing);
    expect(f("from-month").props.value).toBe("4");
    await screen.unmount();
    await show({ ...states.preparing, state: "failed" });
    expect(f("from-month").props.value).toBe("12");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks for nothing offline", async () => {
    const { props, user } = await show({ offline: true });
    expect(f("offline")).toBeOnTheScreen();
    await user.press(f("submit"));
    expect(props.onDownload).not.toHaveBeenCalled();
  });

  it.each(Object.entries<BusinessYearFormProps>(states))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessYearForm {...props} />);
    },
  );
});
