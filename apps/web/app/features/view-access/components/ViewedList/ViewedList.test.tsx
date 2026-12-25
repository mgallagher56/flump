import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ViewedList } from "./ViewedList";
import type { ViewedListProps } from "./ViewedList";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const PEOPLE = [
  { id: "a", name: "Alex", endsOn: "2027-03-25" },
  { id: "b", name: null, endsOn: "2027-12-25" },
];
const show = (more: Partial<ViewedListProps> = {}) => {
  const props = {
    items: PEOPLE,
    open: true,
    onLeave: vi.fn(),
    leaving: false,
    leaveError: null,
    ...more,
  };
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <ViewedList {...props} /> }])}
    />,
  );
  return props;
};

/** The page as its route draws it: whoever was left is no longer in the list. */
const Leaving = () => {
  const [items, setItems] = useState(PEOPLE);
  return (
    <ViewedList
      items={items}
      leaveError={null}
      leaving={false}
      onLeave={({ id }) => setItems(items.filter((item) => item.id !== id))}
      open
    />
  );
};

const alertInCheck = () => within(screen.getByRole("alertdialog")).queryByRole("alert");

describe("<ViewedList />", () => {
  it("lists each person with the last day and a link to their figures", () => {
    show();
    const [alex, unnamed] = screen.getAllByRole("listitem");
    expect(alex?.textContent).toContain("Access ends on 25 March 2027");
    expect(screen.getByRole("link", { name: "Look at Alex's finances" }).getAttribute("href")).toBe(
      "/view/a",
    );
    expect(unnamed?.textContent).toContain("Shared finances");
  });

  it("says when nobody shares with them", () => {
    show({ items: [] });
    expect(
      screen.getByText("Nobody is sharing their finances with you at the moment."),
    ).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("still lets them leave while view-only access is off", () => {
    const { onLeave } = show({ open: false });
    expect(screen.queryByRole("link", { name: /Look at/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stop looking at Alex's finances" }));
    const dialog = screen.getByRole("alertdialog");
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Stop looking" }));
    expect(onLeave).toHaveBeenCalledWith(PEOPLE[0]);
  });

  it("says when leaving did not work, but not in the check for somebody else", () => {
    show({ leaveError: "We could not stop it." });
    fireEvent.click(screen.getByRole("button", { name: "Stop looking at Alex's finances" }));
    expect(alertInCheck()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stop looking" }));
    expect(alertInCheck()?.textContent).toBe("We could not stop it.");
    fireEvent.click(screen.getByRole("button", { name: "Keep looking" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop looking at this person's finances" }));
    expect(alertInCheck()).toBeNull();
  });

  it("puts focus on the heading once the row that was left is gone", async () => {
    render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Leaving /> }])} />);
    const opener = screen.getByRole("button", { name: "Stop looking at Alex's finances" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "Stop looking" }));
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Everyone who shares with you"),
    );
  });
});
