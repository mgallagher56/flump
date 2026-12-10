import { homeFormFromPair, newHomeForm } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vite-plus/test";
import { HomeFormFields } from "./HomeFormFields";

const props = (overrides: Partial<Parameters<typeof HomeFormFields>[0]> = {}) => ({
  state: newHomeForm(),
  onChange: vi.fn(),
  showsOwnership: false,
  savedMortgage: false,
  ...overrides,
});

describe("HomeFormFields", () => {
  test("hides the mortgage's fields until the switch is on, and the switch says so", () => {
    const onChange = vi.fn();
    render(<HomeFormFields {...props({ onChange })} />);
    expect(screen.queryByLabelText("Amount owed")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "There is a mortgage on it" }));
    expect(onChange).toHaveBeenCalledWith({ hasMortgage: true });
  });

  test("with the switch on, shows every mortgage field and no kind of its own", () => {
    render(<HomeFormFields {...props({ state: { ...newHomeForm(), hasMortgage: true } })} />);
    for (const label of [
      "Mortgage name",
      "Amount owed",
      "Interest rate (optional)",
      "Monthly payment (optional)",
      "How it is repaid (optional)",
      "Years left (optional)",
      "Months",
      "Fixed rate ends (optional)",
    ]) {
      expect(screen.getByLabelText(label)).toBeDefined();
    }
    expect(screen.queryByLabelText(/Kind of mortgage/)).toBeNull();
  });

  test("a saved mortgage has no switch, and offers Delete the mortgage instead", () => {
    const onDeleteMortgage = vi.fn();
    const state = homeFormFromPair({
      property: null,
      mortgage: { id: "m1", name: "Nationwide", type: "Mortgage", balance: -1000 },
    });
    render(<HomeFormFields {...props({ state, savedMortgage: true, onDeleteMortgage })} />);
    expect(screen.queryByRole("switch")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete the mortgage" }));
    expect(onDeleteMortgage).toHaveBeenCalledTimes(1);
  });

  test("reports what is typed, by field", () => {
    const onChange = vi.fn();
    render(<HomeFormFields {...props({ onChange })} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Flat" } });
    expect(onChange).toHaveBeenCalledWith({ name: "Flat" });
    fireEvent.change(screen.getByLabelText("Home or rental"), { target: { value: "rental" } });
    expect(onChange).toHaveBeenCalledWith({ kind: "rental" });
  });

  test("shows both ownerships with a note when the saved pair differs, one otherwise", () => {
    const split = { ...newHomeForm(), splitOwnership: true, ownership: "joint" as const };
    const { unmount } = render(
      <HomeFormFields {...props({ state: split, showsOwnership: true })} />,
    );
    expect(screen.getAllByLabelText("Ownership")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "The property" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "The mortgage" })).toBeDefined();
    unmount();
    render(<HomeFormFields {...props({ showsOwnership: true })} />);
    expect(screen.getAllByLabelText("Ownership")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "The mortgage" })).toBeNull();
  });

  test("offers the link select only for the side it chooses", () => {
    const onChoose = vi.fn();
    render(
      <HomeFormFields
        {...props({
          choices: { side: "property", options: [{ id: "p1", name: "Home" }] },
          chosenId: "p1",
          onChoose,
        })}
      />,
    );
    const select = screen.getByLabelText("Which property is this mortgage on");
    expect(select).toHaveProperty("value", "p1");
    expect(screen.queryByLabelText("Which mortgage is on it")).toBeNull();
    fireEvent.change(select, { target: { value: "" } });
    expect(onChoose).toHaveBeenCalledWith("");
  });
});
