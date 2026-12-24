import { DISCARDED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { DiscardImport } from "./DiscardImport";

describe("DiscardImport", () => {
  it("discards only once confirmed, and hands on the closed import", async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn(async () => DISCARDED_BATCH);
    const onDiscarded = vi.fn();
    render(<DiscardImport onDiscard={onDiscard} onDiscarded={onDiscarded} />);
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(await screen.findByRole("button", { name: "Keep it" }));
    expect(onDiscard).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(await screen.findByRole("button", { name: "Discard import" }));
    expect(onDiscarded).toHaveBeenCalledWith(DISCARDED_BATCH);
  });

  it("keeps the question open and says so when it could not be discarded", async () => {
    const user = userEvent.setup();
    render(<DiscardImport onDiscard={() => Promise.reject(new Error("offline"))} />);
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(await screen.findByRole("button", { name: "Discard import" }));
    expect(await screen.findByText(/^The import was not discarded/)).toBeDefined();
    expect(screen.getByText("Discard this import?")).toBeDefined();
  });

  it("names the import it is for in a list", () => {
    render(
      <DiscardImport
        of={{ id: "b1", name: "Stocks ISA", focusAfterId: "import-open-b1" }}
        onDiscard={async () => DISCARDED_BATCH}
      />,
    );
    expect(screen.getByRole("button", { name: "Discard Stocks ISA" })).toBeDefined();
  });
});
