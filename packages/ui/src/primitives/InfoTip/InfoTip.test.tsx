import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { InfoTip } from "./InfoTip";
import { infoTipTriggerRecipe } from "./InfoTip.styles";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe("InfoTip", () => {
  it("is a named button that opens a glossary popover on click", async () => {
    render(<InfoTip term="Personal Allowance">The amount you can earn tax free.</InfoTip>);
    const trigger = screen.getByRole("button", { name: "About Personal Allowance" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Personal Allowance" });
    expect(dialog.textContent).toContain("The amount you can earn tax free.");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps aria-controls valid when a custom id is given", async () => {
    render(
      <InfoTip term="NI" id="ni-body">
        National Insurance.
      </InfoTip>,
    );
    const trigger = screen.getByRole("button", { name: "About NI" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "NI" });
    expect(trigger.getAttribute("aria-controls")).toBe(dialog.id);
  });

  it("closes with Escape", async () => {
    render(<InfoTip term="ISA">A tax-free savings wrapper.</InfoTip>);
    fireEvent.click(screen.getByRole("button", { name: "About ISA" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("accepts a custom accessible label", () => {
    render(
      <InfoTip term="APR" label="What does APR mean?">
        Annual percentage rate.
      </InfoTip>,
    );
    expect(screen.getByRole("button", { name: "What does APR mean?" })).toBeDefined();
  });

  it("can tie its definition to a field with aria-describedby, while closed", () => {
    render(
      <>
        <input aria-describedby="limit-help" aria-label="Credit limit" />
        <InfoTip descriptionId="limit-help" term="Credit limit">
          The most you can borrow on the card.
        </InfoTip>
      </>,
    );
    const described = document.getElementById("limit-help");
    expect(described?.textContent).toBe("The most you can borrow on the card.");
  });
});

describe("InfoTip panel", () => {
  it("has no close button of its own", async () => {
    render(<InfoTip term="ISA">A tax-free savings wrapper.</InfoTip>);
    fireEvent.click(screen.getByRole("button", { name: "About ISA" }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("tints only the icon's disc when open, never the 44px box over the words", () => {
    const raw = infoTipTriggerRecipe.raw({}) as Record<string, Record<string, unknown>>;
    expect(raw["&&[data-state='open']"]).not.toHaveProperty("backgroundColor");
    expect(raw["&&[data-state='open'] > svg"]).toMatchObject({ background: "primary.subtle" });
    expect(raw["@media (any-pointer: coarse)"]).toMatchObject({
      "&&": { width: "touch", height: "touch" },
      "&&:is(:hover, [data-hover], :active, [data-active])": { backgroundColor: "transparent" },
    });
    expect(raw["_highContrast"]).toMatchObject({ "&&": { backgroundColor: "transparent" } });
  });
});
