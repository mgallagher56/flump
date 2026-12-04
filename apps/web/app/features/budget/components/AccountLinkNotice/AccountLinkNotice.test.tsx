import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { AccountLinkNotice } from "./AccountLinkNotice";
import type { AccountLinkNoticeProps } from "./AccountLinkNotice";

// A sample row id, built at run time (no real ids in the repo).
const ROW_ID = ["row", "car", "loan"].join("-");

const renderNotice = (over: Partial<AccountLinkNoticeProps> = {}) => {
  const props: AccountLinkNoticeProps = {
    offer: {
      rowId: ROW_ID,
      rowName: "Car loan payment",
      accountName: "Car loan",
      monthly: 265,
      link: "debt",
    },
    onLink: vi.fn().mockResolvedValue(undefined),
    onKeep: vi.fn(),
    ...over,
  };
  render(<AccountLinkNotice {...props} />);
  return props;
};

describe("AccountLinkNotice", () => {
  it("names the entry, the account and its payment, in whole pounds", () => {
    renderNotice({
      offer: {
        rowId: ROW_ID,
        rowName: "Car loan payment",
        accountName: "Car loan",
        monthly: 1265.4,
        link: "debt",
      },
    });
    const note = screen.getByRole("note", { name: "About Car loan payment" });
    expect(note.textContent).toContain(
      "This matches the monthly payment of £1,265 a month on Car loan. Link it and it changes when the account does.",
    );
  });

  it("calls a savings account's amount the monthly saving", () => {
    renderNotice({
      offer: {
        rowId: ROW_ID,
        rowName: "Savings",
        accountName: "Saver",
        monthly: 250,
        link: "savings",
      },
    });
    expect(screen.getByRole("note").textContent).toContain(
      "monthly saving of £250 a month on Saver",
    );
  });

  it("keeps its two actions in order with Link outlined, Keep quiet ghost, and 44px targets on touch screens", () => {
    renderNotice();
    const note = screen.getByRole("note");
    const buttons = Array.from(note.querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual(["Link to Car loan", "Keep my own figure"]);
    const [link, keep] = buttons;
    expect(link?.getAttribute("data-variant")).toBe("outline");
    expect(keep?.getAttribute("data-variant")).toBe("ghost");
    expect(link?.id).toBe(`account-link-${ROW_ID}-link-btn`);
    expect(link?.getAttribute("data-testid")).toBe(`account-link-${ROW_ID}-link-btn`);
    expect(keep?.id).toBe(`account-link-${ROW_ID}-keep-btn`);
    expect(keep?.getAttribute("data-testid")).toBe(`account-link-${ROW_ID}-keep-btn`);
    expect(link?.className).toContain("[@media_(pointer:_coarse)]:min-h_touch");
    expect(keep?.className).toContain("[@media_(pointer:_coarse)]:min-h_touch");
    const noteClasses = note.className.split(" ");
    // One semantic fill for both themes (surface.slip), with no per-component dark override.
    expect(noteClasses).toContain("bg_surface.slip");
    expect(noteClasses.filter((c) => c.includes("ark:bg_"))).toEqual([]);
    expect(noteClasses).toContain("bd-c_material.paper.edge");
    expect(noteClasses).toContain("mt_0");
    expect(noteClasses).toContain("mr_0");
    expect(noteClasses).toContain("gap_2");
    expect(noteClasses).toContain("md:gap_4");
    expect(note.firstElementChild?.className.split(" ")).toContain("gap_0.5");
  });

  it("keys its controls by the row's id, so two rows with one name, or a name in other scripts, never share an id", () => {
    const { unmount } = render(
      <AccountLinkNotice
        offer={{ rowId: "a-1", rowName: "£฿", accountName: "Saver", monthly: 1, link: "savings" }}
        onKeep={vi.fn()}
        onLink={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Link to Saver" }).id).toBe(
      "account-link-a-1-link-btn",
    );
    unmount();
  });

  it("stays a plain system-colour box in forced colours", () => {
    renderNotice();
    const classes = screen.getByRole("note").className.split(" ");
    expect(classes).toContain("highContrast:bg_Canvas");
    expect(classes).toContain("highContrast:bd-c_CanvasText");
  });

  it("disables Keep my own figure while linking is pending and re-enables it once settled", async () => {
    let resolveLink!: () => void;
    const onLink = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveLink = resolve;
        }),
    );
    renderNotice({ onLink });
    const link = screen.getByTestId<HTMLButtonElement>(`account-link-${ROW_ID}-link-btn`);
    const keep = screen.getByTestId<HTMLButtonElement>(`account-link-${ROW_ID}-keep-btn`);
    expect(keep.disabled).toBe(false);
    fireEvent.click(link);
    await waitFor(() => expect(keep.disabled).toBe(true));
    resolveLink();
    await waitFor(() => expect(keep.disabled).toBe(false));
  });

  it("Link calls onLink", async () => {
    const { onLink } = renderNotice();
    fireEvent.click(screen.getByRole("button", { name: "Link to Car loan" }));
    await waitFor(() => expect(onLink).toHaveBeenCalledTimes(1));
  });

  it("keeps the note when the link fails", async () => {
    const onLink = vi.fn().mockRejectedValue(new Error("no"));
    renderNotice({ onLink });
    fireEvent.click(screen.getByRole("button", { name: "Link to Car loan" }));
    await waitFor(() => expect(onLink).toHaveBeenCalled());
    expect(screen.getByRole("note")).toBeDefined();
  });

  it("Keep my own figure calls onKeep", () => {
    const { onKeep } = renderNotice();
    fireEvent.click(screen.getByRole("button", { name: "Keep my own figure" }));
    expect(onKeep).toHaveBeenCalledTimes(1);
  });
});
