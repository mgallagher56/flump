import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FC } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { CheckInAnswer, CheckInStep as Step } from "../../checkInModel";
import { CHECK_IN_ACCOUNTS, CHECK_IN_DETAILS } from "../../fixtures";
import { useCheckIn } from "../../useCheckIn";
import type { SaveSnapshot } from "../../useSaveSnapshot";
import { CheckInStep } from "./CheckInStep";
import type { CheckInStepLayout } from "./CheckInStep";
import { checkInButton } from "./CheckInStep.styles";

const [everyday, , mortgage, card] = CHECK_IN_ACCOUNTS.map((a) => a.id) as [
  string,
  string,
  string,
  string,
];

const Harness: FC<{
  accountId: string;
  layout?: CheckInStepLayout;
  onAnswer: (step: Step, answer: CheckInAnswer) => void;
  onSave?: SaveSnapshot;
  accounts?: typeof CHECK_IN_ACCOUNTS;
  details?: typeof CHECK_IN_DETAILS;
}> = ({
  accountId,
  layout = "card",
  onAnswer,
  onSave,
  accounts = CHECK_IN_ACCOUNTS,
  details = CHECK_IN_DETAILS,
}) => {
  const checkIn = useCheckIn({
    accounts,
    accountDetails: details,
    month: "2026-11",
    open: true,
    onSave: onSave ?? (async () => true),
  });
  const step = checkIn.steps.find((s) => s.accountId === accountId);
  if (!step) {
    return null;
  }
  return (
    <CheckInStep
      checkIn={checkIn}
      layout={layout}
      onAnswer={(s, a) => {
        onAnswer(s, a);
        void checkIn.confirm(s, a);
      }}
      onRetry={(s) => void checkIn.retry(s)}
      step={step}
    />
  );
};

describe("CheckInStep", () => {
  it("on reopening, a figure typed this month reads Updated, though the saved balance now matches", () => {
    // Saving the month moved the saved balance to the typed figure (£2,345).
    const accounts = CHECK_IN_ACCOUNTS.map((a) =>
      a.id === everyday ? { ...a, balance: 2345 } : a,
    );
    const details = [
      ...CHECK_IN_DETAILS,
      { accountId: everyday, year: 2026, month: 11, value: 2345, source: "manual" },
      { accountId: card, year: 2026, month: 11, value: -640, source: "confirmed" },
    ];
    const { unmount } = render(
      <Harness
        accountId={everyday}
        accounts={accounts}
        details={details}
        layout="row"
        onAnswer={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`checkin-status-${everyday}`).textContent).toBe("Updated £2,345");
    unmount();
    render(
      <Harness
        accountId={card}
        accounts={accounts}
        details={details}
        layout="row"
        onAnswer={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`checkin-status-${card}`).textContent).toBe("No change");
  });

  it("shows the account, last month's figure and the two choices", () => {
    render(<Harness accountId={everyday} onAnswer={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Everyday account" })).toBeDefined();
    expect(screen.getByText("Current balance: £3,360")).toBeDefined();
    expect(
      screen.getByRole("textbox", { name: "New balance in pounds, Everyday account" }),
    ).toBeDefined();
    const update = screen.getByRole("button", { name: "Update" }) as HTMLButtonElement;
    expect(update.disabled).toBe(true);
    expect(update.getAttribute("data-variant")).toBe("outline");
    expect(update.className).toContain("border-style_dashed");
    expect(update.className).toContain("bd-c_border.strong");
    expect(update.className).toContain("trf_none");
    // Button's sm size sets the 40px control height (44px on touch); no second, smaller height
    // competes with it, and Button's default px / bold weight stay intact.
    expect(update.className.split(" ")).not.toContain("min-h_9");
    expect(update.className).not.toContain("px_3.5");
    expect(update.className).not.toContain("fw_semibold");
    const noChange = screen.getByRole("button", { name: "No change" });
    expect(noChange).toBeDefined();
    expect(noChange.getAttribute("data-variant")).toBe("outline");
    expect(noChange.className).not.toContain("px_3.5");
    expect(noChange.className).not.toContain("fw_semibold");
  });

  it("enables Update with a soft mint fill once a figure is typed and sends it", async () => {
    const onAnswer = vi.fn();
    render(<Harness accountId={everyday} onAnswer={onAnswer} />);
    const update = screen.getByRole("button", { name: "Update" }) as HTMLButtonElement;
    expect(update.disabled).toBe(true);
    await userEvent.type(screen.getByRole("textbox", { name: /New balance/ }), "3412.50");
    expect(update.disabled).toBe(false);
    expect(update.className).toContain("bg_primary.subtle");
    await userEvent.click(update);
    expect(onAnswer.mock.calls[0]?.[1]).toEqual({ kind: "update", value: 3412.5 });
    await waitFor(() => expect(screen.getByText("Updated £3,412.50")).toBeDefined());
    expect(screen.getByRole("button", { name: "Change Everyday account" })).toBeDefined();
  });

  it("names the field with its unit and the account, no leading comma", () => {
    render(<Harness accountId={card} onAnswer={vi.fn()} />);
    expect(
      screen.getByRole("textbox", { name: "Amount owed now in pounds, Credit card" }),
    ).toBeDefined();
    for (const button of screen.getAllByRole("button")) {
      expect(button.textContent?.trim() || button.getAttribute("aria-label")).toBeTruthy();
    }
  });

  it("shows a calculated figure that is kept with one press", async () => {
    const onAnswer = vi.fn();
    render(<Harness accountId={mortgage} onAnswer={onAnswer} />);
    expect(screen.getByText("Calculated")).toBeDefined();
    expect(screen.getByText("£186,000")).toBeDefined();
    expect(
      screen.getByText(
        "From your interest rate of 4.5% and monthly payment of £1,250 since October 2026.",
      ),
    ).toBeDefined();
    // The same layout as every step: the field, Update, then Keep this figure in No change's place.
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Update", "Keep this figure"]);
    expect(buttons[1]?.getAttribute("data-variant")).toBe("outline");
    expect(screen.getByRole("textbox", { name: /Amount owed now in pounds/ })).toBeDefined();
    // The calculated figure stands alone: no saved balance beside it, open or done.
    expect(screen.queryByText(/Current balance/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Keep this figure" }));
    expect(onAnswer.mock.calls[0]?.[1]).toEqual({ kind: "keepCalculated" });
    await waitFor(() => expect(screen.getByText("Calculated £186,000")).toBeDefined());
    expect(screen.queryByText(/Current balance/)).toBeNull();
  });

  it("takes a different figure in the same field", async () => {
    const onAnswer = vi.fn();
    render(<Harness accountId={mortgage} onAnswer={onAnswer} />);
    const field = screen.getByRole("textbox", { name: /Amount owed now/ });
    await userEvent.type(field, "185900");
    await userEvent.click(screen.getByRole("button", { name: "Update" }));
    expect(onAnswer.mock.calls[0]?.[1]).toEqual({ kind: "update", value: 185_900 });
  });

  it("shows an inline error when the save fails and saves again on Try again", async () => {
    const onSave = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<Harness accountId={everyday} onAnswer={vi.fn()} onSave={onSave as SaveSnapshot} />);
    await userEvent.click(screen.getByRole("button", { name: "No change" }));
    await waitFor(() =>
      expect(
        screen.getByText("We could not save this balance. Nothing has changed. Try again."),
      ).toBeDefined(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText("No change")).toBeDefined());
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it("collapses a saved desktop row to its status", async () => {
    render(<Harness accountId={everyday} layout="row" onAnswer={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "No change" }));
    await waitFor(() => expect(screen.getByTestId(`checkin-status-${everyday}`)).toBeDefined());
    expect(screen.queryByText("Current balance: £3,360")).toBeNull();
  });

  describe("button styles", () => {
    const update = JSON.stringify(checkInButton.raw({ emphasis: "update", isDisabled: false }));
    const secondary = JSON.stringify(
      checkInButton.raw({ emphasis: "secondary", isDisabled: false }),
    );
    const disabled = JSON.stringify(checkInButton.raw({ emphasis: "update", isDisabled: true }));

    it("hovers with tokens whose text pairs are in the contrast matrix, never a hand mix", () => {
      for (const css of [update, secondary]) {
        expect(css).not.toContain("color-mix");
        // primary.emphasis is proven on the canvas and the card only, not on primary.subtle.
        expect(css).not.toContain("primary.emphasis");
      }
    });

    it("hovers Update and No change on primary.subtleHover and still moves the border to primary", () => {
      for (const emphasis of ["update", "secondary"] as const) {
        const outline = (
          checkInButton.raw({ emphasis, isDisabled: false }) as Record<string, unknown>
        )["&[data-variant='outline']"] as { _enabled?: { _hover?: Record<string, string> } };
        // raw() writes the bg shorthand out as background.
        expect(outline._enabled?._hover, emphasis).toMatchObject({
          background: "primary.subtleHover",
          borderColor: "primary",
        });
      }
    });

    it("sets its padding, radius and weight only on the outline button, where they beat Button's own", () => {
      const raw = checkInButton.raw({ emphasis: "update", isDisabled: false }) as Record<
        string,
        unknown
      >;
      for (const key of ["paddingInline", "borderRadius", "fontWeight", "borderWidth"]) {
        expect(raw).not.toHaveProperty(key);
      }
      expect(JSON.stringify(raw["&[data-variant='outline']"])).toContain('"borderRadius":"lg"');
    });

    it("lifts a hovered Update or No change 2px as the prototype does, by transform, only while motion is allowed", async () => {
      const user = userEvent.setup();
      render(<Harness accountId={everyday} onAnswer={vi.fn()} />);
      const same = screen.getByTestId(`checkin-same-${everyday}`);
      await user.hover(same);
      // The lift is Button's own: a 2px translate under the device's motion-allowed condition,
      // so it never moves the layout and the system's reduced motion stops it.
      expect(same.className.split(" ")).toContain("motionSafe:hover:trf_translateY(-2px)");
      // Flump's own Pause motion (useMotionPreference, data-motion on <html>) stops it too, for
      // every check-in button.
      for (const emphasis of ["update", "secondary"] as const) {
        for (const isDisabled of [false, true]) {
          const raw = checkInButton.raw({ emphasis, isDisabled }) as Record<string, unknown>;
          expect(raw["html[data-motion=reduce] &"], `${emphasis} ${isDisabled}`).toEqual({
            transform: "none",
          });
        }
      }
    });

    it("keeps a disabled Update still on hover: no lift, no press", () => {
      const css = checkInButton.raw({ emphasis: "update", isDisabled: true }) as Record<
        string,
        unknown
      >;
      const disabledKey = Object.keys(css).find((k) => k.includes(":disabled:hover"));
      expect(disabledKey).toContain(":disabled:active");
      expect(css[disabledKey ?? ""]).toMatchObject({ transform: "none", boxShadow: "none" });
    });

    it("draws an enabled Update bold, as the prototype does", () => {
      expect(update).toContain('"fontWeight":"bold"');
    });

    it("keeps system colours in forced colours: ButtonText enabled, GrayText disabled", () => {
      expect(secondary).toContain(
        '"_highContrast":{"borderColor":"ButtonText","color":"ButtonText"}',
      );
      expect(disabled).toContain('"_highContrast":{"borderColor":"GrayText","color":"GrayText"}');
    });
  });
});
