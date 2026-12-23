import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/** The Split a bill tool: web's `SplitBillCalculator`, with the same engine figures and words. */
async function show() {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  await render(
    <ThemeProvider scheme="light">
      <Calculator slug="split-a-bill-calculator" guide={null} />
    </ThemeProvider>,
  );
}

async function type(key: "bill" | "tipPercent" | "people", text: string) {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await user.clear(screen.getByTestId(`tool-inputs-${key}`));
  if (text) {
    await user.type(screen.getByTestId(`tool-inputs-${key}`), text);
  }
}
const outcome = () => screen.getByTestId("tool-outcome-headline");

describe("the Split a bill calculator", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("starts from web's example, with no projection notice as it is a sum", async () => {
    await show();
    expect(outcome()).toHaveTextContent(/£20\.00/);
    expect(outcome()).toHaveTextContent(/£80\.00 between 4 people, with no tip\./);
    expect(screen.queryByTestId("projection-notice")).toBeNull();
  });

  it("follows the bill, the tip and the number of people, to the penny", async () => {
    await show();
    await type("bill", "100.01");
    await type("people", "3");
    // £100.01 between 3: £33.33 each leaves 2p.
    expect(outcome()).toHaveTextContent(/£33\.33/);
    expect(outcome()).toHaveTextContent(/2 people pay £0\.01 more, so it adds up\./);
    // Two decimal places, as web: 8.25% of £100.01 is £8.25.
    await type("tipPercent", "8.25");
    expect(outcome()).toHaveTextContent(/£108\.26 between 3 people, with a tip of £8\.25\./);
  });

  it("says how many it used for no people, and reads an empty bill as nothing to pay", async () => {
    await show();
    await type("people", "");
    expect(outcome()).toHaveTextContent(/£80\.00 between 2 people, with no tip\./);
    await type("bill", "");
    expect(outcome()).toHaveTextContent(/£0\.00 between 2 people, with no tip\./);
  });

  it("reads the result out once typing settles", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    await show();
    await type("people", "2");
    await act(() => jest.advanceTimersByTime(SETTLE_MS));
    expect(announce).toHaveBeenLastCalledWith(
      "Each person pays £40.00. £80.00 between 2 people, with no tip.",
    );
  });
});
