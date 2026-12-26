import { BUSINESS_YEAR as COPY } from "@flump/copy/businessYear";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessAccountant } from "./BusinessAccountant";

const props = { payments: ACME.payments, moneyIn: ACME.moneyIn, currency: "GBP", today: TODAY };

describe("BusinessAccountant", () => {
  it("opens the year pack form, and shows nothing while there is nothing to pack", async () => {
    const { rerender, container } = render(<BusinessAccountant {...props} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: COPY.open }));
    expect(await screen.findByRole("dialog", { name: COPY.formTitle })).toBeTruthy();
    await user.keyboard("{Escape}");
    rerender(<BusinessAccountant {...props} moneyIn={[]} payments={[]} />);
    expect(container.childElementCount).toBe(0);
  });
});
