import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { Alert } from "react-native";
import { PayHistoryMovedOnError } from "../../data/payHistory";
import { ShowInPage } from "../../navigation/showInPage";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { paid } from "../PayLineChart/PayLineChart.states";
import { PayOverTime } from "./PayOverTime";
import type { PayOverTimeProps } from "./PayOverTime";
import { payOverTimeStates } from "./PayOverTime.states";

const user = () => userEvent.setup();
const press = (name: string) => user().press(screen.getByRole("button", { name }));
const choose = async (list: string, option: string) => {
  await user().press(screen.getByTestId(`pay-history-form-${list}`));
  await user().press(screen.getByRole("radio", { name: option }));
};

const showInPage = jest.fn();
beforeEach(() => showInPage.mockClear());

async function draw(props: PayOverTimeProps) {
  const changes = {
    add: jest.fn(async () => undefined),
    change: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined),
  };
  await render(
    <ThemeProvider scheme="light">
      <ShowInPage.Provider value={showInPage}>
        <PayOverTime {...props} changes={changes} />
      </ShowInPage.Provider>
    </ThemeProvider>,
  );
  return changes;
}

const loadingRoom = () =>
  viewStyle(screen.getByTestId("pay-over-time-loading-card").props.style).minHeight;

function LastPay() {
  const [entries, setEntries] = useState([paid("2024-04", 41_000)]);
  const changes = { ...payOverTimeStates.line.changes, remove: async () => setEntries([]) };
  return (
    <PayOverTime {...payOverTimeStates.line} held={null} entries={entries} changes={changes} />
  );
}

const confirmRemoval = (alert: jest.SpiedFunction<typeof Alert.alert>) =>
  act(async () => {
    alert.mock.calls
      .at(-1)?.[2]
      ?.find(({ text }) => text === "Remove pay")
      ?.onPress?.();
  });

describe("PayOverTime", () => {
  it("keeps the room one amount takes while pay loads, more of it for larger text", async () => {
    jest.useFakeTimers();
    await render(
      <ThemeProvider scheme="light" textScale={1.4}>
        <PayOverTime {...payOverTimeStates.loading} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTime(1000));
    const card = screen.getByTestId("pay-over-time-loading-card");
    // 148 at 1.4 times.
    expect(viewStyle(card.props.style).minHeight).toBeCloseTo(207.2, 5);
    expect(screen.getByTestId("pay-over-time-loading")).toBeOnTheScreen();
    jest.useRealTimers();
  });

  it("keeps the room a line takes when one is on its way, more of it on a wide screen", async () => {
    jest.useFakeTimers();
    await render(
      <ThemeProvider scheme="light" textScale={1.4}>
        <PayOverTime {...payOverTimeStates.loadingLine} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTime(1000));
    // Words 22.4 + 24 + 21, gaps 4 + 4 of 16, panel 32 + 8 + 16.8 + 120 + 4.5 + 30.8, the toggle and
    // the button 48 each: 443.5, and text at 140% adds 0.4 of its 101.
    expect(loadingRoom()).toBeCloseTo(483.9, 5);
    await fireEvent(screen.getByTestId("pay-over-time-loading-card"), "layout", {
      nativeEvent: { layout: { width: 532 } },
    });
    // A plot of 500 is 150 high, 30 more.
    expect(loadingRoom()).toBeCloseTo(513.9, 5);
    jest.useRealTimers();
  });

  it("leads with the pay held now, then the line and its list, newest first", async () => {
    await draw(payOverTimeStates.line);
    expect(screen.getByText("£45,000 a year since April 2026")).toBeOnTheScreen();
    expect(screen.getByText("Up from £41,000.")).toBeOnTheScreen();
    expect(screen.getByTestId("pay-over-time-line")).toBeOnTheScreen();
    await press("Show and edit each change");
    const rows = screen.getAllByTestId(/^pay-over-time-row-/);
    expect(rows).toHaveLength(3);
    for (const [index, amount] of ["45000", "41000", "36000"].entries()) {
      expect(rows[index]).toHaveProp("testID", `pay-over-time-row-${amount}`);
    }
  });

  it("saves the month the pay held began before it adds earlier pay", async () => {
    const changes = await draw(payOverTimeStates.onePay);
    await press("Add earlier pay");
    await choose("needed-month", "April");
    await user().type(screen.getByTestId("pay-history-form-amount"), "41000");
    await choose("month", "April");
    await choose("year", "2024");
    await press("Save");
    expect(changes.change).toHaveBeenCalledWith(
      { id: "45000", updatedAt: "2026-12-01T09:00:00.000Z" },
      { startMonth: "2026-04" },
    );
    expect(changes.add).toHaveBeenCalledWith({
      kind: "salary",
      amount: 41_000,
      startMonth: "2024-04",
    });
    expect(screen.getByTestId("pay-over-time-toast")).toHaveTextContent("Pay saved.");
  });

  it("keeps the sheet open with the reason when a save is refused", async () => {
    const changes = await draw(payOverTimeStates.line);
    changes.change.mockRejectedValue(new Error("Nothing has changed."));
    await press("Show and edit each change");
    await user().press(screen.getByTestId("pay-over-time-edit-41000"));
    await press("Save");
    expect(screen.getByTestId("pay-history-form-error")).toHaveTextContent("Nothing has changed.");
  });

  it("closes the form when the pay had changed elsewhere, and says so by the list", async () => {
    const changes = await draw(payOverTimeStates.line);
    changes.change.mockRejectedValue(new PayHistoryMovedOnError("This was changed."));
    await press("Show and edit each change");
    await user().press(screen.getByTestId("pay-over-time-edit-41000"));
    await press("Save");
    expect(screen.getByTestId("pay-over-time-error")).toHaveTextContent("This was changed.");
    expect(showInPage).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("pay-history-form-amount")).toBeNull();
  });

  it("says what was saved when only the month was", async () => {
    const changes = await draw(payOverTimeStates.onePay);
    changes.add.mockRejectedValue(new Error("Nothing has changed."));
    await press("Add earlier pay");
    await choose("needed-month", "April");
    await user().type(screen.getByTestId("pay-history-form-amount"), "41000");
    await choose("month", "April");
    await choose("year", "2024");
    await press("Save");
    expect(screen.getByTestId("pay-history-form-error")).toHaveTextContent(
      "The month is saved, but your earlier pay is not. Try again.",
    );
  });

  it("removes earlier pay once confirmed", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const changes = await draw(payOverTimeStates.line);
    await press("Show and edit each change");
    await user().press(screen.getByTestId("pay-over-time-edit-41000"));
    await press("Remove");
    expect(changes.remove).not.toHaveBeenCalled();
    expect(alert.mock.calls.at(-1)?.[1]).toBe(
      "£41,000 a year, from Apr 2024, will be removed from your pay history.",
    );
    await confirmRemoval(alert);
    expect(changes.remove).toHaveBeenCalledWith("41000");
  });

  it("keeps to the pay Flump has while a change waits on this phone, and cannot be changed", async () => {
    await draw(payOverTimeStates.waiting);
    expect(screen.getByText("£45,000 a year since April 2026")).toBeOnTheScreen();
    expect(screen.getByTestId("pay-over-time-waiting")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Add earlier pay" })).toBeNull();
    await screen.unmount();
    // No pay history read before it: what Flump holds is not known, so no pay is named.
    await draw(payOverTimeStates.firstWaiting);
    expect(screen.getByTestId("pay-over-time-waiting")).toBeOnTheScreen();
    expect(screen.queryByTestId("pay-over-time-now")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add earlier pay" })).toBeNull();
  });

  it("offers no change while the profile is behind pay changed elsewhere, and blames no kept change", async () => {
    await draw({ ...payOverTimeStates.waiting, waiting: false });
    expect(screen.queryByTestId("pay-over-time-waiting")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add earlier pay" })).toBeNull();
    await screen.unmount();
    // A change kept here that leaves the pay as it was, such as its hours.
    await draw({ ...payOverTimeStates.line, waiting: true });
    expect(screen.queryByTestId("pay-over-time-waiting")).toBeNull();
    expect(screen.getByRole("button", { name: "Add earlier pay" })).toBeOnTheScreen();
  });

  it("says the last pay was removed when nothing is left to show", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await render(
      <ThemeProvider scheme="light">
        <LastPay />
      </ThemeProvider>,
    );
    await press("Show and edit each change");
    await user().press(screen.getByTestId("pay-over-time-edit-41000"));
    await press("Remove");
    await confirmRemoval(alert);
    expect(screen.getByText("Pay removed.")).toBeOnTheScreen();
    expect(screen.queryByTestId("pay-over-time")).toBeNull();
  });

  it("says why there is nothing to show", async () => {
    await draw(payOverTimeStates.offline);
    expect(screen.getByTestId("pay-over-time-offline")).toBeOnTheScreen();
    await screen.unmount();
    const onRetry = jest.fn();
    await draw({ ...payOverTimeStates.notLoaded, onRetry });
    expect(screen.getByTestId("pay-over-time-load-error")).toBeOnTheScreen();
    await press("Try again");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PayOverTime {...payOverTimeStates.line} />);
  });
});
