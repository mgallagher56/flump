import { SIGN_UP_ADVERT } from "@flump/copy/settings";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SIGN_UP_ADVERT_INTENT } from "~/features/settings/signUpAdvert";
import { SignUpAdvertSetting } from "./SignUpAdvertSetting";

const fetcher = vi.hoisted(() => ({
  state: "idle",
  data: undefined as { ok: boolean } | undefined,
  submit: vi.fn(),
}));
vi.mock("react-router", () => ({ useFetcher: () => fetcher }));

describe("SignUpAdvertSetting", () => {
  beforeEach(() => {
    fetcher.data = undefined;
    fetcher.submit.mockReset();
  });

  it("names the advert, asks for its removal, then says it has gone", () => {
    const { rerender } = render(<SignUpAdvertSetting advert="meta-budget-jan" />);
    expect(screen.getByText(/"meta-budget-jan"/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: SIGN_UP_ADVERT.remove }));
    expect(fetcher.submit).toHaveBeenCalledWith(
      { intent: SIGN_UP_ADVERT_INTENT },
      { method: "post" },
    );
    fetcher.data = { ok: true };
    rerender(<SignUpAdvertSetting advert={null} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.activeElement?.textContent).toBe(SIGN_UP_ADVERT.removed);
  });

  it("says nothing when the name is only missing, because it was never saved or not read", () => {
    const { container, rerender } = render(<SignUpAdvertSetting advert="meta-budget-jan" />);
    rerender(<SignUpAdvertSetting advert={null} />);
    expect(container.textContent).toBe("");
  });

  it("says so when it could not be removed, and keeps the button", () => {
    fetcher.data = { ok: false };
    render(<SignUpAdvertSetting advert="meta-budget-jan" />);
    expect(screen.getByRole("alert").textContent).toBe(SIGN_UP_ADVERT.failed);
    expect(screen.getByRole("button", { name: SIGN_UP_ADVERT.remove })).toBeDefined();
  });
});
