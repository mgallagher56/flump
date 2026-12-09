import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { FigureWorkingGroup } from "./FigureWorkingGroup";
import { figureWorkingGroupRecipe } from "./FigureWorkingGroup.styles";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const working = (figureLabel: string, total: number) => ({
  kind: "sum" as const,
  figureLabel,
  parts: [{ labelKey: "a", label: "first part", sign: "+" as const, amount: total }],
  total,
});

const totalWorking = working("total in your pots", 84_200);
const goingInWorking = working("going in each month", 640);
const cashWorking = working("cash", 12_500);

const name = (figure: string) => `How ${figure} is worked out`;
const trigger = (figure: string) => screen.getByRole("button", { name: name(figure) });

function Page({ grouped = true }: { grouped?: boolean }) {
  const figures = (
    <>
      <FigureWorking id="pension-total-working" working={totalWorking} />
      <FigureWorking id="pension-going-in-working" working={goingInWorking} />
      <FigureWorking id="pension-cash-working" working={cashWorking} />
    </>
  );
  return (
    <>
      <button type="button">Before</button>
      {grouped ? (
        <FigureWorkingGroup label="How these figures are worked out">{figures}</FigureWorkingGroup>
      ) : (
        figures
      )}
      <button type="button">After</button>
    </>
  );
}

/** Two grouped workings, the second removed by a button. */
function Removable() {
  const [shown, setShown] = useState(true);
  return (
    <>
      <FigureWorkingGroup label="How these figures are worked out">
        <FigureWorking working={totalWorking} />
        {shown ? <FigureWorking working={goingInWorking} /> : null}
      </FigureWorkingGroup>
      <button type="button" onClick={() => setShown(false)}>
        Remove
      </button>
    </>
  );
}

/** Two grouped workings, the second shown or not by a prop, so it goes without moving focus. */
function Shrinking({ shown }: { shown: boolean }) {
  return (
    <FigureWorkingGroup label="How these figures are worked out">
      <FigureWorking working={totalWorking} />
      {shown ? <FigureWorking working={goingInWorking} /> : null}
    </FigureWorkingGroup>
  );
}

/** Two grouped workings; the focused second gives way to a control that takes focus itself. */
function Replacing({ shown }: { shown: boolean }) {
  return (
    <FigureWorkingGroup label="How these figures are worked out">
      <FigureWorking working={totalWorking} />
      {shown ? (
        <FigureWorking working={goingInWorking} />
      ) : (
        <button ref={(button) => button?.focus()} type="button">
          Retry
        </button>
      )}
    </FigureWorkingGroup>
  );
}

describe("FigureWorkingGroup", () => {
  it("makes the triggers one Tab stop: Tab passes the group in one hop each way", async () => {
    const user = userEvent.setup();
    render(<Page />);
    expect(trigger("total in your pots").tabIndex).toBe(0);
    expect(trigger("going in each month").tabIndex).toBe(-1);
    expect(trigger("cash").tabIndex).toBe(-1);

    await user.click(screen.getByRole("button", { name: "Before" }));
    await user.tab();
    expect(document.activeElement).toBe(trigger("total in your pots"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(trigger("total in your pots"));
  });

  it("leaves every trigger a Tab stop without a group", async () => {
    const user = userEvent.setup();
    render(<Page grouped={false} />);
    await user.click(screen.getByRole("button", { name: "Before" }));
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(trigger("going in each month"));
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("moves with the arrow keys, wrapping, and Home and End", async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Before" }));
    await user.tab();

    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("going in each month"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(trigger("cash"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("total in your pots"));
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(trigger("cash"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(trigger("going in each month"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(trigger("total in your pots"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(trigger("cash"));
    // Other keys are left alone: no dialog opened and focus stayed put.
    await user.keyboard("a");
    expect(document.activeElement).toBe(trigger("cash"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("brings Tab back to the trigger last used, the only one with tabindex 0", async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Before" }));
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(trigger("going in each month").tabIndex).toBe(0);
    expect(trigger("total in your pots").tabIndex).toBe(-1);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(trigger("going in each month"));
  });

  it("makes a trigger opened by pointer the Tab stop, so the keyboard picks up from there", async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(trigger("cash"));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger("cash").tabIndex).toBe(0);
    expect(trigger("total in your pots").tabIndex).toBe(-1);
    await user.tab();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(trigger("cash"));
  });

  it.each([
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])("opens the focused working on %s and returns focus to it on Escape", async (_key, keys) => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Before" }));
    await user.tab();
    await user.keyboard("{ArrowRight}");
    await user.keyboard(keys);
    const dialog = await screen.findByRole("dialog", { name: "How this is worked out" });
    expect(dialog.textContent).toContain("£640");
    // Arrow keys inside the open working do not move to another trigger.
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("dialog").textContent).toContain("£640");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger("going in each month"));
  });

  it("is a group named by its label, with no hint text in each trigger's description", () => {
    render(<Page />);
    expect(screen.queryByRole("toolbar")).toBeNull();
    const group = screen.getByRole("group", { name: "How these figures are worked out" });
    for (const figure of ["total in your pots", "going in each month", "cash"]) {
      expect(group.contains(trigger(figure))).toBe(true);
      expect(trigger(figure).getAttribute("aria-describedby")).toBeNull();
    }
  });

  it("keeps a lone trigger an ordinary Tab stop, in no named group", () => {
    render(
      <FigureWorkingGroup label="How these figures are worked out">
        <FigureWorking working={totalWorking} />
      </FigureWorkingGroup>,
    );
    expect(trigger("total in your pots").tabIndex).toBe(0);
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByLabelText("How these figures are worked out")).toBeNull();
  });

  it("names no group when it holds no trigger", () => {
    render(
      <FigureWorkingGroup label="How these figures are worked out">
        <p>No figures yet</p>
      </FigureWorkingGroup>,
    );
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByLabelText("How these figures are worked out")).toBeNull();
  });

  it("drops the group role and name when it shrinks to one trigger", () => {
    const { rerender } = render(<Shrinking shown />);
    expect(screen.getByRole("group", { name: "How these figures are worked out" })).toBeDefined();
    rerender(<Shrinking shown={false} />);
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("moves with Up and Down as with Left and Right, since the cards stack on a phone", async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Before" }));
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(trigger("going in each month"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(trigger("cash"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(trigger("total in your pots"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(trigger("cash"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(trigger("going in each month"));
  });

  it("hands the Tab stop to the first trigger when the chosen one goes", async () => {
    const user = userEvent.setup();
    render(<Removable />);
    await user.click(trigger("total in your pots"));
    await user.keyboard("{Escape}");
    await user.keyboard("{ArrowRight}");
    expect(trigger("going in each month").tabIndex).toBe(0);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(trigger("total in your pots").tabIndex).toBe(0);
  });

  it("moves focus to the new Tab stop when the focused trigger goes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Shrinking shown />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("going in each month"));
    rerender(<Shrinking shown={false} />);
    await waitFor(() => expect(document.activeElement).toBe(trigger("total in your pots")));
    expect(trigger("total in your pots").tabIndex).toBe(0);
  });

  it("leaves focus alone when the focused trigger goes and focus has already moved on", async () => {
    // The focused trigger unmounts (so the group means to refocus) and a control mounted in the
    // same commit takes focus: the group must not take it back.
    const user = userEvent.setup();
    const { rerender } = render(<Replacing shown />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("going in each month"));
    rerender(<Replacing shown={false} />);
    const replacement = screen.getByRole("button", { name: "Retry" });
    await waitFor(() => expect(trigger("total in your pots").tabIndex).toBe(0));
    expect(document.activeElement).toBe(replacement);
  });

  it("draws no box of its own, so the page layout is unchanged", () => {
    expect(figureWorkingGroupRecipe.raw({})).toHaveProperty(["display"], "contents");
  });
});
