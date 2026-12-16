import { INVOICING_FIELD_MESSAGES } from "@flump/finance-engine/invoicing";
import { render, screen, userEvent } from "@testing-library/react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WorkLogEntryForm } from "./WorkLogEntryForm";
import type { WorkLogEntryFormProps } from "./WorkLogEntryForm";
import { workLogEntryFormStates } from "./WorkLogEntryForm.states";

async function renderForm(props: WorkLogEntryFormProps) {
  await render(
    <ThemeProvider scheme="light">
      <WorkLogEntryForm {...props} />
    </ThemeProvider>,
  );
}

describe("WorkLogEntryForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("starts with an empty rate and Line amount: Not set when no default rate is saved", async () => {
    await renderForm(workLogEntryFormStates.addNoDefaultRate);
    expect(screen.getByTestId("work-log-entry-form-rate").props.value).toBe("");
    expect(screen.getByText("Default rate: Not set.")).toBeOnTheScreen();
    expect(screen.getByText("Line amount: Not set")).toBeOnTheScreen();
    expect(screen.getByText("Income source: Self-employed")).toBeOnTheScreen();
    expect(screen.queryByText("Line amount: £0")).toBeNull();
  });

  it("computes live line amount from engine and submits trimmed CreateWorkLogPayload", async () => {
    const onSaveAdd = jest.fn();
    await renderForm({ ...workLogEntryFormStates.addWithDefaultRate, onSaveAdd });
    // By hand: 3.5 hrs x £80/hr = £280.
    expect(screen.getByText("Default rate: £80 per hour.")).toBeOnTheScreen();
    expect(screen.getByText("Line amount: £280")).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveAdd).toHaveBeenCalledWith({
      date: "2026-11-21",
      description: "Accessibility review",
      hoursWorked: 3.5,
      hourlyRate: 80,
      clientName: "Britannia Media Ltd",
      notes: null,
      incomeSource: "self-employed",
    });
  });

  it("edit mode renders description, hours and rate only (no date or client)", async () => {
    const onSaveEdit = jest.fn();
    await renderForm({ ...workLogEntryFormStates.editEntry, onSaveEdit });
    expect(screen.getByText("Edit work entry")).toBeOnTheScreen();
    expect(screen.queryByTestId("work-log-entry-form-date")).toBeNull();
    expect(screen.queryByTestId("work-log-entry-form-client")).toBeNull();
    expect(screen.queryByTestId("work-log-entry-form-income-source")).toBeNull();
    // By hand: 10 x £62.50 = £625.
    expect(screen.getByText("Line amount: £625")).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveEdit).toHaveBeenCalledWith({
      description: "Frontend accessibility pass",
      hoursWorked: 10,
      hourlyRate: 62.5,
      notes: null,
    });
  });

  it("sends the optional extra detail on add, trimmed", async () => {
    const onSaveAdd = jest.fn();
    await renderForm({ ...workLogEntryFormStates.addWithDefaultRate, onSaveAdd });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("work-log-entry-form-notes"), "  Went through checkout  ");
    await user.press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Accessibility review",
        notes: "Went through checkout",
      }),
    );
  });

  it("keeps the saved extra detail on edit and clears it when emptied", async () => {
    const user = userEvent.setup();
    const onSaveEdit = jest.fn();
    await renderForm({
      ...workLogEntryFormStates.editEntry,
      initial: { ...workLogEntryFormStates.editEntry.initial, notes: "Saved detail" },
      onSaveEdit,
    });
    expect(screen.getByTestId("work-log-entry-form-notes").props.value).toBe("Saved detail");
    await user.clear(screen.getByTestId("work-log-entry-form-notes"));
    await user.press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveEdit).toHaveBeenCalledWith(expect.objectContaining({ notes: null }));
  });

  it("shows exact engine field lines and sends nothing for empty, unreadable or out-of-bounds values", async () => {
    const onSaveAdd = jest.fn();
    const onInvalid = jest.fn();
    await renderForm({ ...workLogEntryFormStates.addNoDefaultRate, onSaveAdd, onInvalid });
    const user = userEvent.setup();

    await user.clear(screen.getByTestId("work-log-entry-form-date-day"));
    await user.type(screen.getByTestId("work-log-entry-form-client"), "c".repeat(201));
    await user.clear(screen.getByTestId("work-log-entry-form-hours"));
    await user.type(screen.getByTestId("work-log-entry-form-hours"), "10000.01");
    await user.type(screen.getByTestId("work-log-entry-form-rate"), "50.125");
    await user.press(screen.getByTestId("work-log-entry-form-submit"));

    expect(onSaveAdd).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Enter a valid date worked.")).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.descriptionMissing)).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.clientNameTooLong)).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.hours)).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.rate)).toBeOnTheScreen();

    // Clearing the error when typing and checking 10bn rate refusal
    await user.type(screen.getByTestId("work-log-entry-form-description"), "Work");
    expect(screen.queryByText(INVOICING_FIELD_MESSAGES.descriptionMissing)).toBeNull();

    await user.clear(screen.getByTestId("work-log-entry-form-rate"));
    await user.type(screen.getByTestId("work-log-entry-form-rate"), "10000000000");
    await user.press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveAdd).not.toHaveBeenCalled();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.rate)).toBeOnTheScreen();
  });

  it("offline keeps typed values, shows connection notice and disables submit", async () => {
    const onSaveAdd = jest.fn();
    await renderForm({ ...workLogEntryFormStates.offlineWithError, onSaveAdd });
    expect(screen.getByTestId("work-log-entry-form-description").props.value).toBe(
      "Typed before connection dropped",
    );
    expect(screen.getByTestId("work-log-entry-form-offline")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveAdd).not.toHaveBeenCalled();
  });

  it("saves later: Save works offline, one line says when it goes, no connection notice", async () => {
    const onSaveAdd = jest.fn();
    await renderForm({ ...workLogEntryFormStates.addSavesLater, onSaveAdd });
    expect(screen.getByTestId("work-log-entry-form-later")).toHaveTextContent(
      OFFLINE_EDITS.formNote,
    );
    expect(screen.queryByTestId("work-log-entry-form-offline")).toBeNull();
    expect(screen.getByTestId("work-log-entry-form-submit")).toBeEnabled();
    await userEvent.setup().press(screen.getByTestId("work-log-entry-form-submit"));
    // 2 hours at £75 an hour, sent as typed.
    expect(onSaveAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Typed on the train",
        hoursWorked: 2,
        hourlyRate: 75,
      }),
    );
  });

  it("saves later in edit mode: the change is handed on with the line shown", async () => {
    const onSaveEdit = jest.fn();
    await renderForm({ ...workLogEntryFormStates.editSavesLater, onSaveEdit });
    expect(screen.getByTestId("work-log-entry-form-later")).toHaveTextContent(
      OFFLINE_EDITS.formNote,
    );
    await userEvent.setup().press(screen.getByTestId("work-log-entry-form-submit"));
    expect(onSaveEdit).toHaveBeenCalledWith({
      description: "Frontend accessibility pass",
      hoursWorked: 10,
      hourlyRate: 62.5,
      notes: null,
    });
  });

  it("without savesLater, no line about sending later", async () => {
    await renderForm(workLogEntryFormStates.addWithDefaultRate);
    expect(screen.queryByTestId("work-log-entry-form-later")).toBeNull();
  });

  it.each(Object.entries(workLogEntryFormStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<WorkLogEntryForm {...props} />);
    },
  );
});
