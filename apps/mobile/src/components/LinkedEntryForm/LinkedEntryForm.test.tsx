import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { LinkedEntryForm } from "./LinkedEntryForm";
import type { LinkedEntryFormProps } from "./LinkedEntryForm";
import { linkedEntryFormStates } from "./LinkedEntryForm.states";

const themed = (props: LinkedEntryFormProps) => (
  <ThemeProvider scheme="light">
    <LinkedEntryForm {...props} />
  </ThemeProvider>
);
const draw = (props: LinkedEntryFormProps) => render(themed(props));

describe("LinkedEntryForm", () => {
  it("saves the figure, the share and the dates it shows", async () => {
    const onSave = jest.fn();
    await draw({ ...linkedEntryFormStates.rent, onSave });
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Rent each month"));
    await user.type(screen.getByLabelText("Rent each month"), "1000");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      amount: 1000,
      ownership: { ownership: "joint", sharePercent: 50 },
      dates: { startMonth: null, endMonth: null, amountChanges: [] },
    });
  });

  it("saves the payment date of a cost, and offers none on money in", async () => {
    const onSave = jest.fn();
    const { rent, notSet } = linkedEntryFormStates;
    const { unmount } = await draw({ ...rent, view: { ...rent.view, paymentDay: null }, onSave });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("linked-entry-form-payment-day"));
    await user.press(screen.getByRole("radio", { name: "Comes out on the 1st" }));
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ paymentDay: 1 }));
    await unmount();
    await draw(notSet);
    expect(screen.queryByTestId("linked-entry-form-payment-day")).toBeNull();
  });

  it("a figure kept elsewhere is read only, with the way there and nothing to save", async () => {
    const onPress = jest.fn();
    const onDelete = jest.fn();
    const { account } = linkedEntryFormStates;
    await draw({
      ...account,
      view: { ...account.view, link: { label: "Open Stocks ISA", onPress } },
      onDelete,
    });
    expect(screen.getByLabelText("Amount a month, £150")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Open Stocks ISA" }));
    await user.press(screen.getByRole("button", { name: "Delete entry" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("a figure that is not set says so, never £0", async () => {
    await draw(linkedEntryFormStates.notSet);
    expect(screen.getByLabelText("Amount a month, Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("refuses what the check refuses, and says why", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await draw({
      ...linkedEntryFormStates.rent,
      onSave,
      onInvalid,
      checkAmount: () => "Enter an amount",
    });
    await userEvent.setup().press(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter an amount")).toBeOnTheScreen();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("dates take the form's place and give it back, with no later amounts", async () => {
    const onStep = jest.fn();
    await draw({ ...linkedEntryFormStates.rent, onStep });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("linked-entry-form-dates-button"));
    expect(screen.getByTestId("linked-entry-form-dates-form")).toBeOnTheScreen();
    expect(onStep).toHaveBeenLastCalledWith(expect.any(Function));
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Rent each month")).toBeOnTheScreen();
    expect(onStep).toHaveBeenLastCalledWith(null);
  });

  it("a figure not set yet can stay so while the share changes", async () => {
    const onSave = jest.fn();
    const { rent } = linkedEntryFormStates;
    // A page drawn again hands the form equal facts in new objects: that is no change.
    const unset = () => ({
      ...rent,
      view: {
        ...rent.view,
        field: { ...rent.view.field, initial: null },
        ownership: { ...rent.view.ownership },
        dates: { ...rent.view.dates },
      },
      onSave,
      checkAmount: () => "Enter an amount",
    });
    const { rerender } = await draw(unset());
    await rerender(themed(unset()));
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(screen.getByTestId("linked-entry-form-ownership-share"));
    await user.type(screen.getByTestId("linked-entry-form-ownership-share"), "40");
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ ownership: { ownership: "joint", sharePercent: 40 } }),
    );
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("amount");
  });

  it("offline, Save waits", async () => {
    const onSave = jest.fn();
    await draw({ ...linkedEntryFormStates.offline, onSave });
    await userEvent.setup().press(screen.getByTestId("linked-entry-form-save"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each(Object.entries(linkedEntryFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<LinkedEntryForm {...props} />);
  });
});
