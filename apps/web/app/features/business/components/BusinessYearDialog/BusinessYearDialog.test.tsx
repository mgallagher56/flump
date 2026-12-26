import { WEB_EXPORT } from "@flump/copy/accountData";
import { BUSINESS_YEAR as COPY } from "@flump/copy/businessYear";
import { fireEvent, render, screen, waitForElementToBeRemoved } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { DownloadError } from "~/utils/downloadFile";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessYearDialog } from "./BusinessYearDialog";
import type { BusinessYearDialogProps } from "./BusinessYearDialog";

const show = (download = vi.fn<NonNullable<BusinessYearDialogProps["download"]>>()) => {
  render(
    <BusinessYearDialog
      open
      currency="GBP"
      download={download}
      moneyIn={ACME.moneyIn}
      payments={ACME.payments}
      today={TODAY}
      onClose={vi.fn<() => void>()}
    />,
  );
  return { download, user: userEvent.setup() };
};
const lastDay = () => screen.getByLabelText(/^Last day/);
const press = () => screen.getByRole("button", { name: COPY.download });

describe("BusinessYearDialog", () => {
  it("starts with the last twelve whole months, says what is in them and downloads them", async () => {
    const { download, user } = show();
    const list = screen.getByRole("list", { name: COPY.holds });
    expect(list.textContent).toMatch(/Payments2/);
    expect(list.textContent).toMatch(/no receipt2/);
    expect(list.textContent).toContain("£153.40");
    await user.click(press());
    expect(download).toHaveBeenCalledWith({ from: "2025-12-01", to: "2026-11-30" });
    expect(await screen.findByText(COPY.done)).toBeTruthy();
  });

  it("changes what it says with the days, and takes back what it said of the last file", async () => {
    const { user } = show();
    await user.click(press());
    await screen.findByText(COPY.done);
    fireEvent.change(lastDay(), { target: { value: "2026-12-31" } });
    await waitForElementToBeRemoved(() => screen.queryByText(COPY.done));
    expect(screen.getByRole("list", { name: COPY.holds }).textContent).toContain("£200.20");
  });

  it("says what is wrong with the days once it is sent, and downloads nothing", async () => {
    const { download, user } = show();
    fireEvent.change(lastDay(), { target: { value: "2025-11-30" } });
    expect(screen.queryByText(COPY.toBefore)).toBeNull();
    await user.click(press());
    expect(screen.getByText(COPY.toBefore)).toBeTruthy();
    expect(document.activeElement).toBe(lastDay());
    expect(download).not.toHaveBeenCalled();
  });

  it.each([
    ["failed", WEB_EXPORT.failed],
    ["rate_limited", WEB_EXPORT.rateLimited],
  ] as const)("a download that %s says so", async (reason, words) => {
    const { user } = show(vi.fn().mockRejectedValue(new DownloadError(reason)));
    await user.click(press());
    expect((await screen.findByRole("alert")).textContent).toContain(words);
  });
});
