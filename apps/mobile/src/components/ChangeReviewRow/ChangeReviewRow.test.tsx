import { render, screen, userEvent } from "@testing-library/react-native";
import {
  BUSINESS_DETAILS_NOTE,
  CHANGED_BADGE,
  changeReason,
  duplicateNote,
  paymentDetailsNote,
  usedByNote,
} from "../../copy/imports";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChangeReviewRow } from "./ChangeReviewRow";
import type { ChangeReviewRowProps } from "./ChangeReviewRow";
import { changeReviewRowStates } from "./ChangeReviewRow.states";

const draw = (props: ChangeReviewRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ChangeReviewRow {...props} />
    </ThemeProvider>,
  );

describe("ChangeReviewRow", () => {
  it("names the tick box by the action and the title, and shows the title", async () => {
    await draw(changeReviewRowStates.edit);
    const box = screen.getByRole("checkbox", { name: "Edit: Website changes" });
    expect(box.props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    expect(screen.getByText("Website changes")).toBeOnTheScreen();
  });

  it.each([
    ["add", changeReviewRowStates.add, "Add: Gym membership"],
    ["delete", changeReviewRowStates.remove, "Delete: Flat rent"],
  ] as const)("a %s's box is named %s", async (_action, props, name) => {
    await draw(props);
    expect(screen.getByRole("checkbox", { name })).toBeOnTheScreen();
  });

  it("an edit shows Now and After for each field, formatted as web's review formats them", async () => {
    await draw(changeReviewRowStates.edit);
    expect(screen.getByTestId("change-row-w1-field-hoursWorked").props.accessibilityLabel).toBe(
      "Hours worked. Now: 3. After: 4.",
    );
    expect(screen.getByTestId("change-row-w1-field-hourlyRate").props.accessibilityLabel).toBe(
      "Hourly rate. Now: £45.00. After: £50.00.",
    );
    expect(screen.getByTestId("change-row-w1-field-date").props.accessibilityLabel).toBe(
      "Date. Now: 1 December 2026. After: 2 December 2026.",
    );
  });

  it("an add shows a Value, named as the form names a choice, and no Now", async () => {
    await draw(changeReviewRowStates.add);
    expect(screen.getByTestId("change-row-b1-field-amount").props.accessibilityLabel).toBe(
      "Amount. Value: £32.00.",
    );
    expect(screen.getByTestId("change-row-b1-field-category").props.accessibilityLabel).toBe(
      "Category. Value: Expenses.",
    );
    expect(screen.getByTestId("change-row-b1-field-frequency").props.accessibilityLabel).toBe(
      "How often. Value: Monthly.",
    );
  });

  it("a delete shows what is saved now and no After", async () => {
    await draw(changeReviewRowStates.remove);
    expect(screen.getByTestId("change-row-t1-field-amount").props.accessibilityLabel).toBe(
      "Amount. Now: £900.00.",
    );
  });

  it("calls onToggle with the change's ref and the new tick", async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();
    await draw({ ...changeReviewRowStates.editUnticked, onToggle });
    await user.press(screen.getByRole("checkbox"));
    expect(onToggle).toHaveBeenCalledWith("w1", true);
  });

  it("says a possible duplicate is not ticked, as a hint on the box", async () => {
    await draw(changeReviewRowStates.duplicate);
    const box = screen.getByRole("checkbox");
    expect(box.props.accessibilityHint).toBe(duplicateNote("work_log"));
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
  });

  it("says a business details change is unticked until ticked and warned about", async () => {
    await draw(changeReviewRowStates.businessDetails);
    expect(screen.getByRole("checkbox").props.accessibilityHint).toBe(BUSINESS_DETAILS_NOTE);
  });

  it("notes staged text that looks like bank details, naming the field, on its own line", async () => {
    await draw({
      ...changeReviewRowStates.businessDetails,
      row: {
        ...changeReviewRowStates.businessDetails.row,
        fields: [
          {
            name: "businessAddress",
            before: null,
            after: "Pay to sort code 12-34-56",
            format: "text",
          },
        ],
      },
    });
    expect(screen.getByRole("checkbox").props.accessibilityHint).toBe(
      `${BUSINESS_DETAILS_NOTE}\n${paymentDetailsNote(["businessAddress"])}`,
    );
  });

  it("says another change uses this one", async () => {
    await draw(changeReviewRowStates.usedByAnother);
    expect(screen.getByRole("checkbox").props.accessibilityHint).toBe(usedByNote(["invoice"]));
  });

  it("a change that cannot be saved is off and unticked, with the plain reason, and may be marked changed", async () => {
    await draw(changeReviewRowStates.conflict);
    const box = screen.getByRole("checkbox", { disabled: true });
    expect(box.props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    expect(box.props.accessibilityHint).toBe(
      changeReason({ code: "stale_target", status: "conflict", kind: "work_log" }),
    );
    expect(screen.getByText(CHANGED_BADGE)).toBeOnTheScreen();
  });

  it("shows a ticked change as unticked while it cannot be saved", async () => {
    await draw({ ...changeReviewRowStates.blocked, ticked: true });
    expect(screen.getByRole("checkbox").props.accessibilityState).toMatchObject({
      checked: false,
      disabled: true,
    });
  });

  it("takes no press while saving", async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();
    await draw({ ...changeReviewRowStates.saving, onToggle });
    await user.press(screen.getByRole("checkbox"));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("names an untitled change as web does", async () => {
    await draw({
      ...changeReviewRowStates.edit,
      row: { ...changeReviewRowStates.edit.row, title: "  " },
    });
    expect(screen.getByRole("checkbox", { name: "Edit: Untitled entry" })).toBeOnTheScreen();
  });

  it.each(Object.entries(changeReviewRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ChangeReviewRow {...props} />);
  });
});
