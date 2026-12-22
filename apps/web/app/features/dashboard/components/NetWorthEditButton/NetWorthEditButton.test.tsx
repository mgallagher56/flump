import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { NetWorthEditButton, netWorthEditOffered } from "./NetWorthEditButton";
import type { NetWorthEditButtonProps } from "./NetWorthEditButton";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderButton = (props: Partial<NetWorthEditButtonProps> = {}) => {
  const onSave = props.onSave ?? vi.fn().mockResolvedValue(undefined);
  render(
    <MemoryRouter>
      <NetWorthEditButton
        choices={{ property: true, studentLoan: false, pension: true }}
        countPension={false}
        countProperty
        countStudentLoan
        onSave={onSave}
        {...props}
      />
    </MemoryRouter>,
  );
  return { onSave };
};

const openDialog = () => {
  fireEvent.click(screen.getByRole("button", { name: "Change what counts" }));
  return screen.getByRole("dialog", { name: "What counts in your net worth" });
};

describe("<NetWorthEditButton />", () => {
  it("opens Settings' net worth choices in a dialog, only those that apply", () => {
    renderButton();
    const button = screen.getByRole("button", { name: "Change what counts" });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    const dialog = openDialog();
    expect(
      within(dialog)
        .getAllByRole("switch")
        .map((el) => el.id),
    ).toEqual(["net-worth-counts-property", "net-worth-counts-pension"]);
    expect(within(dialog).queryByRole("region")).toBeNull();
  });

  it("saves a change in place through onSave", async () => {
    const { onSave } = renderButton();
    const dialog = openDialog();
    fireEvent.click(within(dialog).getByRole("switch", { name: /pensions/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ netWorthCountsPension: true }));
    // Still open: the person sees the choice saved and closes it when done.
    expect(screen.getByRole("dialog")).toBeDefined();
  });

  it("offers every choice when the accounts could not be read, as Settings does", () => {
    renderButton({ choices: null });
    expect(within(openDialog()).getAllByRole("switch")).toHaveLength(3);
  });

  it("offers to add a home value when the home is not counted yet", () => {
    renderButton({ homeValueMissing: true });
    const dialog = openDialog();
    expect(dialog.textContent).toContain(
      "A mortgaged property is not counted until you add its value.",
    );
    expect(within(dialog).getByRole("link", { name: "Add an estimate" }).getAttribute("href")).toBe(
      "/app/accounts?add=property",
    );
  });

  it("is offered while at least one choice applies, and when that is unknown", () => {
    expect(netWorthEditOffered(null)).toBe(true);
    expect(netWorthEditOffered({ property: false, studentLoan: false, pension: false })).toBe(
      false,
    );
    expect(netWorthEditOffered({ property: false, studentLoan: true, pension: false })).toBe(true);
  });
});
