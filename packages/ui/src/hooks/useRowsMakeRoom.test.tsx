import { render, screen } from "@testing-library/react";
import { useRef } from "react";
import type { FC } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeAnimations } from "../testing/fakeAnimations";
import { useRowsMakeRoom } from "./useRowsMakeRoom";

const Rows: FC<{ ids: ReadonlyArray<string>; shown?: number }> = ({ ids, shown = ids.length }) => {
  const ref = useRef<HTMLUListElement>(null);
  useRowsMakeRoom(ref, ids);
  return (
    <ul ref={ref}>
      {ids.slice(0, shown).map((id) => (
        <li key={id}>{id}</li>
      ))}
    </ul>
  );
};

const withDialog = (ids: ReadonlyArray<string>) => (
  <>
    <Rows ids={ids} />
    <div role="alertdialog">Add account</div>
  </>
);

let animations = fakeAnimations();

beforeEach(() => {
  animations = fakeAnimations();
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(56);
});

afterEach(() => {
  vi.restoreAllMocks();
  animations.restore();
  document.documentElement.removeAttribute("data-motion");
});

describe("useRowsMakeRoom", () => {
  it("opens the space of a new row, and nothing on first view", () => {
    const { rerender } = render(<Rows ids={["Current", "Pension"]} />);
    expect(animations.played).toHaveLength(0);
    rerender(<Rows ids={["Current", "Cash ISA", "Pension"]} />);
    expect(animations.played).toHaveLength(1);
    const [opening] = animations.played;
    expect(opening?.element).toBe(screen.getByText("Cash ISA"));
    expect(opening?.keyframes[0]?.height).toBe("0px");
    expect(opening?.keyframes[1]?.height).toBe("56px");
    expect(opening?.options).toMatchObject({ duration: 320, delay: 0 });
  });

  it("folds away the space of removed rows, above the row that followed them", () => {
    const { rerender } = render(<Rows ids={["Current", "Cash ISA", "Savings", "Pension"]} />);
    rerender(<Rows ids={["Current", "Pension"]} />);
    expect(animations.played).toHaveLength(1);
    expect(animations.played[0]?.element).toBe(screen.getByText("Pension"));
    expect(animations.played[0]?.keyframes[0]).toEqual({ marginTop: "112px" });
  });

  it("folds away the last row at the end of the list", () => {
    const { rerender } = render(<Rows ids={["Current", "Pension"]} />);
    rerender(<Rows ids={["Current"]} />);
    expect(animations.played[0]?.element).toBe(screen.getByRole("list"));
    expect(animations.played[0]?.keyframes[0]).toEqual({ paddingBottom: "56px" });
  });

  it("waits for the dialog the change was made in to leave", () => {
    const { rerender } = render(withDialog(["Current"]));
    rerender(withDialog(["Current", "Pension"]));
    expect(animations.played[0]?.options).toMatchObject({ delay: 200, fill: "backwards" });
  });

  it("stays still when Show all reveals rows, and when the whole list is another one", () => {
    const { rerender } = render(<Rows ids={["Current", "Cash ISA", "Pension"]} shown={1} />);
    rerender(<Rows ids={["Current", "Cash ISA", "Pension"]} />);
    rerender(<Rows ids={["Card", "Loan"]} />);
    expect(animations.played).toHaveLength(0);
  });

  it("folds away a row that Show all had revealed", () => {
    const { rerender } = render(<Rows ids={["Current", "Cash ISA", "Pension"]} shown={1} />);
    rerender(<Rows ids={["Current", "Cash ISA", "Pension"]} />);
    rerender(<Rows ids={["Current", "Pension"]} />);
    expect(animations.played[0]?.element).toBe(screen.getByText("Pension"));
    expect(animations.played[0]?.keyframes[0]).toEqual({ marginTop: "56px" });
  });

  it("changes at once with reduced motion", () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    const { rerender } = render(<Rows ids={["Current"]} />);
    rerender(<Rows ids={["Current", "Pension"]} />);
    expect(animations.played).toHaveLength(0);
  });
});

const Late: FC<{ ids: ReadonlyArray<string>; drawn: boolean }> = ({ ids, drawn }) => {
  const ref = useRef<HTMLUListElement>(null);
  useRowsMakeRoom(ref, ids);
  return drawn ? (
    <ul ref={ref}>
      {ids.map((id) => (
        <li key={id}>{id}</li>
      ))}
    </ul>
  ) : null;
};

describe("useRowsMakeRoom, one row for another", () => {
  it("opens the new row and folds the old one when the count stays the same", () => {
    const { rerender } = render(<Rows ids={["Current", "Cash ISA"]} />);
    rerender(<Rows ids={["Current", "Pension"]} />);
    const [opening, closing] = animations.played;
    expect(animations.played).toHaveLength(2);
    expect(opening?.element).toBe(screen.getByText("Pension"));
    // Nothing follows the removed row, so its 56px closes at the end of the list.
    expect(closing?.element).toBe(screen.getByRole("list"));
    expect(closing?.keyframes[0]).toEqual({ paddingBottom: "56px" });
  });

  it("changes at once in a browser that cannot animate elements", () => {
    animations.restore();
    const { rerender } = render(<Rows ids={["Current"]} />);
    rerender(<Rows ids={["Current", "Pension"]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("waits for a list that is not drawn yet, and treats it as a first view", () => {
    const { rerender } = render(<Late drawn={false} ids={["Current"]} />);
    rerender(<Late drawn ids={["Current", "Pension"]} />);
    expect(animations.played).toHaveLength(0);
  });
});
