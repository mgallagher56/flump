import { Plus } from "@flump/icons/web";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { FC } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import {
  PageActions,
  PageActionsProvider,
  useRegisteredPageActions,
  useRegisterPageActions,
} from "./PageActions";
import type { PageAction } from "./PageActions";

const actions = (onAdd = vi.fn(), onCheckIn = vi.fn()): Array<PageAction> => [
  {
    id: "check-in",
    label: "Start monthly check-in",
    variant: "outline",
    href: "/app/accounts?checkIn=1",
    onSelect: onCheckIn,
  },
  { id: "add", label: "Add account", icon: Plus, href: "/app/accounts?add=1", onSelect: onAdd },
];

describe("PageActions", () => {
  it("draws every action in the section spot, in order, from md only", () => {
    const { container } = render(<PageActions actions={actions()} />);
    const root = domAs(container.firstElementChild, HTMLElement);
    expect(root.getAttribute("data-shown-at")).toBe("md-up");
    expect(root.className).toContain("d_none");
    expect(root.className).toContain("md:d_flex");
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Start monthly check-in", "Add account"]);
    expect(links.map((l) => l.id)).toEqual(["check-in", "add"]);
    expect(links.map((l) => l.getAttribute("data-variant"))).toEqual(["outline", "primary"]);
  });

  it("gives the main action a medium button with its icon before the label", () => {
    render(<PageActions actions={actions()} />);
    const add = screen.getByRole("link", { name: "Add account" });
    // md: 24px side padding (sm has 16px).
    expect(add.className).toContain("px_6");
    expect(add.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(add.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("runs onSelect on click and does not follow the link", () => {
    const onAdd = vi.fn();
    render(<PageActions actions={actions(onAdd)} />);
    const notPrevented = fireEvent.click(screen.getByRole("link", { name: "Add account" }));
    expect(notPrevented).toBe(false);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("follows a link that has no onSelect", () => {
    render(
      <PageActions actions={[{ id: "go", label: "Add account", href: "/app/accounts?add=1" }]} />,
    );
    expect(fireEvent.click(screen.getByRole("link", { name: "Add account" }))).toBe(true);
  });

  it("draws a plain button when there is no link", () => {
    const onAdd = vi.fn();
    render(
      <PageActions
        actions={[{ id: "add-debt", label: "Add a debt", icon: Plus, onSelect: onAdd }]}
      />,
    );
    const button = screen.getByRole("button", { name: "Add a debt" });
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("draws nothing with no actions", () => {
    expect(render(<PageActions actions={[]} />).container.innerHTML).toBe("");
  });
});

/** Lists what the provider holds, with a button per action that runs it. */
const Reader: FC = () => (
  <ul>
    {useRegisteredPageActions().map((a) => (
      <li key={a.id}>
        <button type="button" onClick={a.onSelect}>
          {a.label}
        </button>
      </li>
    ))}
  </ul>
);

const Page: FC<{ list?: ReadonlyArray<PageAction> }> = ({ list }) => {
  useRegisterPageActions(list);
  return null;
};

/** A page whose action's handler changes on the first Next and its label on the second. */
const Stateful: FC<{ first: () => void; second: () => void }> = ({ first, second }) => {
  const [step, setStep] = useState(0);
  useRegisterPageActions([
    { id: "add", label: step === 2 ? "Add another" : "Add", onSelect: step ? second : first },
  ]);
  return (
    <button type="button" onClick={() => setStep((s) => s + 1)}>
      Next
    </button>
  );
};

const labels = () => screen.queryAllByRole("button").map((b) => b.textContent);

describe("the page actions registry", () => {
  it("holds the mounted page's actions and drops them when it unmounts", () => {
    const { rerender } = render(
      <PageActionsProvider>
        <Page list={actions()} />
        <Reader />
      </PageActionsProvider>,
    );
    expect(labels()).toEqual(["Start monthly check-in", "Add account"]);
    rerender(
      <PageActionsProvider>
        <Reader />
      </PageActionsProvider>,
    );
    expect(labels()).toEqual([]);
  });

  it("registers nothing for an empty or missing list", () => {
    render(
      <PageActionsProvider>
        <Page list={[]} />
        <Page />
        <Reader />
      </PageActionsProvider>,
    );
    expect(labels()).toEqual([]);
  });

  it("keeps the next page's actions when the previous page unmounts after it registered", () => {
    const next: Array<PageAction> = [{ id: "debt", label: "Add a debt" }];
    const { rerender } = render(
      <PageActionsProvider>
        <Page key="a" list={actions()} />
        <Reader />
      </PageActionsProvider>,
    );
    // Both mounted for a moment, the new one registering last: then the old one goes.
    rerender(
      <PageActionsProvider>
        <Page key="a" list={actions()} />
        <Page key="b" list={next} />
        <Reader />
      </PageActionsProvider>,
    );
    rerender(
      <PageActionsProvider>
        <Page key="b" list={next} />
        <Reader />
      </PageActionsProvider>,
    );
    expect(labels()).toEqual(["Add a debt"]);
  });

  it("runs the page's latest onSelect, and follows a changed label", () => {
    const first = vi.fn();
    const second = vi.fn();
    render(
      <PageActionsProvider>
        <Stateful first={first} second={second} />
        <Reader />
      </PageActionsProvider>,
    );
    act(() => screen.getByRole("button", { name: "Next" }).click());
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    act(() => screen.getByRole("button", { name: "Next" }).click());
    expect(screen.getByRole("button", { name: "Add another" })).toBeDefined();
  });

  it("does nothing outside a provider", () => {
    render(<Page list={actions()} />);
    render(<Reader />);
    expect(labels()).toEqual([]);
  });
});
