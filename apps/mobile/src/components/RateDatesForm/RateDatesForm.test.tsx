import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RateDatesForm } from "./RateDatesForm";
import type { RateDatesFormProps } from "./RateDatesForm";
import { rateDatesFormStates } from "./RateDatesForm.states";

const draw = (props: RateDatesFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <RateDatesForm {...props} />
    </ThemeProvider>,
  );
const press = (id: string) => userEvent.setup().press(screen.getByTestId(`rate-dates-${id}`));
const type = async (id: string, text: string) => {
  const field = screen.getByTestId(`rate-dates-${id}`);
  await userEvent.setup().clear(field);
  await userEvent.setup().type(field, text);
};
const typeDate = async (id: string, day: string, month: string, year: string) => {
  await type(`${id}-day`, day);
  await type(`${id}-month`, month);
  await type(`${id}-year`, year);
};

describe("RateDatesForm", () => {
  it("adds a second rate beside the saved one and saves both, earliest first", async () => {
    const onSave = jest.fn();
    await draw({ ...rateDatesFormStates.saved, onSave });
    expect(screen.getByText(/the estimate uses this mortgage's 5\.1% rate/)).toBeOnTheScreen();
    await press("add");
    await type("rate-2", "4.75");
    await typeDate("from-2", "1", "10", "2026");
    await typeDate("until-2", "30", "9", "2028");
    await press("save");
    expect(onSave.mock.calls).toEqual([
      [
        [
          { startDate: "2024-05-01", endDate: "2026-09-30", ratePct: 2.19 },
          { startDate: "2026-10-01", endDate: "2028-09-30", ratePct: 4.75 },
        ],
      ],
    ]);
  });

  it("refuses rates that share a day, and sends nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...rateDatesFormStates.saved, onSave });
    await press("add");
    await type("rate-2", "4.75");
    await typeDate("from-2", "30", "9", "2026");
    await typeDate("until-2", "30", "9", "2028");
    await press("save");
    expect(screen.getByTestId("rate-dates-error")).toHaveTextContent(
      "Two rates cannot cover the same day. Change the dates so they do not overlap.",
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses a half-typed rate, and a date that is not real", async () => {
    const onSave = jest.fn();
    await draw({ ...rateDatesFormStates.noRates, onSave });
    await type("rate-1", "4");
    await press("save");
    expect(screen.getByTestId("rate-dates-error")).toHaveTextContent(/^Fill in the rate/);
    await typeDate("from-1", "31", "2", "2026");
    await typeDate("until-1", "31", "3", "2027");
    await press("save");
    expect(screen.getByTestId("rate-dates-error")).toHaveTextContent(/^Choose a real date/);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("leaves a rate it cannot read as typed, and does not save it", async () => {
    const onSave = jest.fn();
    await draw({ ...rateDatesFormStates.saved, onSave });
    await userEvent.setup().clear(screen.getByTestId("rate-dates-rate-1"));
    await type("rate-1", "4.625");
    expect(screen.getByTestId("rate-dates-rate-1")).toHaveDisplayValue("4.625");
    await press("save");
    expect(screen.getByTestId("rate-dates-error")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("clears every rate when the last one is removed", async () => {
    const onSave = jest.fn();
    await draw({ ...rateDatesFormStates.saved, onSave });
    await press("remove-1");
    await press("save");
    expect(onSave.mock.calls).toEqual([[[]]]);
  });

  it("says why a save failed, and sends nothing offline", async () => {
    await draw(rateDatesFormStates.failed);
    expect(screen.getByTestId("rate-dates-error")).toBeOnTheScreen();
    await screen.unmount();
    const onSave = jest.fn();
    await draw({ ...rateDatesFormStates.offline, onSave });
    await press("save");
    expect(screen.getByTestId("rate-dates-offline")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("holds at double text", async () => {
    await expectHoldsAtDoubleText(<RateDatesForm {...rateDatesFormStates.saved} />);
  });
});
