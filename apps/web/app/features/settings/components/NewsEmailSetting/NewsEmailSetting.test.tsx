import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { NEWS_EMAILS, SAVE } from "@flump/copy/settings";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { NewsEmailSetting } from "./NewsEmailSetting";
import type { NewsEmailSettingProps } from "./NewsEmailSetting";

const setup = (props: Partial<NewsEmailSettingProps> = {}) => {
  const onToggle = vi.fn();
  render(
    <NewsEmailSetting
      subscribed={false}
      pending={false}
      failure={null}
      onToggle={onToggle}
      {...props}
    />,
  );
  const toggle = screen.getByRole<HTMLInputElement>("switch", { name: NEWS_EMAIL_CONSENT.label });
  return { onToggle, toggle };
};

describe("<NewsEmailSetting />", () => {
  test("off: shows the consent wording, no error, and asks to join", () => {
    const { onToggle, toggle } = setup();
    expect(toggle.checked).toBe(false);
    expect(screen.getByText(NEWS_EMAIL_CONSENT.hint)).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(toggle);
    expect(onToggle.mock.calls).toEqual([[true]]);
  });

  test("on: asks to leave", () => {
    const { onToggle, toggle } = setup({ subscribed: true });
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(onToggle.mock.calls).toEqual([[false]]);
  });

  test("waits while a change saves", () => {
    expect(setup({ pending: true }).toggle.disabled).toBe(true);
  });

  test.each([
    ["failed", SAVE.failed],
    ["unverified", NEWS_EMAILS.unverified],
  ] as const)("says why a change did not save (%s)", (failure, words) => {
    setup({ failure });
    expect(screen.getByRole("alert").textContent).toBe(words);
  });
});
