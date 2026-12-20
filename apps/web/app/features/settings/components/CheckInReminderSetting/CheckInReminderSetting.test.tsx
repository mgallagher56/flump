import { CHECK_IN_REMINDER_CONSENT } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { CHECK_IN_DAY_ERROR } from "~/features/settings/components/CheckInDaySetting/CheckInDaySetting";
import { CheckInReminderSetting } from "./CheckInReminderSetting";
import type { CheckInReminderSettingProps } from "./CheckInReminderSetting";

const isChecked = (el: HTMLElement) => el instanceof HTMLInputElement && el.checked;

const setup = (props: Partial<CheckInReminderSettingProps> = {}) => {
  const onToggle = vi.fn();
  render(
    <CheckInReminderSetting
      optedIn={false}
      pending={false}
      failed={false}
      onToggle={onToggle}
      {...props}
    />,
  );
  return {
    onToggle,
    toggle: screen.getByRole("switch", { name: CHECK_IN_REMINDER_CONSENT.label }),
  };
};

describe("<CheckInReminderSetting />", () => {
  test("shows the consent wording: the label and the hint saying there are no figures", () => {
    setup();
    expect(screen.getByText(CHECK_IN_REMINDER_CONSENT.hint)).toBeDefined();
    expect(CHECK_IN_REMINDER_CONSENT.hint).toContain("no figures");
    expect(document.body.textContent).not.toMatch(/overdue|streak|behind/i);
  });

  test("turns on and off through onToggle with the new state", () => {
    const off = setup();
    expect(isChecked(off.toggle)).toBe(false);
    fireEvent.click(off.toggle);
    expect(off.onToggle).toHaveBeenCalledWith(true);
  });

  test("an opted-in switch is on and turning it off sends false", () => {
    const { toggle, onToggle } = setup({ optedIn: true });
    expect(isChecked(toggle)).toBe(true);
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  test("is disabled while a change saves", () => {
    const { toggle } = setup({ pending: true });
    expect(toggle.hasAttribute("disabled")).toBe(true);
  });

  test("says nothing went wrong before a failure", () => {
    setup();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("says the change did not save, in the day select's words, after a failure", () => {
    setup({ failed: true });
    expect(screen.getByRole("alert").textContent).toBe(CHECK_IN_DAY_ERROR);
  });
});
