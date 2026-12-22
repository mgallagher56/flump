import { fireEvent, screen, within } from "@testing-library/react";

/** Months a test may step through before the date is taken to be out of reach. */
const MAX_MONTH_STEPS = 36;

/** Opens a DatePicker from its trigger, the element its label names. */
const openCalendar = (trigger: HTMLElement) => {
  fireEvent.click(trigger);
  return screen.getByRole("dialog", { name: "Calendar" });
};

/** The day button for an ISO date, stepping months until the calendar shows it. */
const findDay = (calendar: HTMLElement, iso: string) => {
  for (let step = 0; step <= MAX_MONTH_STEPS; step += 1) {
    const day = calendar.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`);
    if (day) {
      return day;
    }
    const shown = calendar.querySelector("[data-iso]")?.getAttribute("data-iso") ?? "";
    fireEvent.click(
      within(calendar).getByRole("button", {
        name: iso < shown ? "Previous month" : "Next month",
      }),
    );
  }
  throw new Error(`The calendar never reached ${iso}`);
};

/** Picks an ISO date ("2026-11-21") in a DatePicker, as a person would: open, step, press. */
export const pickDate = (trigger: HTMLElement, iso: string) => {
  fireEvent.click(findDay(openCalendar(trigger), iso));
};

/** Empties a clearable DatePicker with its Clear button. */
export const clearDate = (trigger: HTMLElement) => {
  fireEvent.click(within(openCalendar(trigger)).getByRole("button", { name: "Clear" }));
};

/** Whether a DatePicker offers an ISO date, closing the calendar again. */
export const offersDate = (trigger: HTMLElement, iso: string) => {
  const calendar = openCalendar(trigger);
  const offered = !findDay(calendar, iso).disabled;
  fireEvent.keyDown(calendar, { key: "Escape" });
  return offered;
};
