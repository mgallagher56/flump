import { materialGradients } from "@flump/tokens";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { appLookRule } from "../../testing/appLookRules";
import { Button, ButtonLink, IconButton } from "./Button";
import { buttonRecipe } from "./Button.styles";

describe("Button Primitive", () => {
  it("renders with default primary variant and handles click", () => {
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Optimise ISA</Button>);
    const btn = screen.getByRole("button", { name: "Optimise ISA" });
    expect(btn).toBeDefined();
    fireEvent.click(btn);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("primary variant fills with primary.solid", () => {
    render(<Button>Save</Button>);
    const cls = screen.getByRole("button", { name: "Save" }).className;
    expect(cls).toContain("bg_primary.solid");
    expect(cls).not.toMatch(/(^|\s)bg_primary(\s|$)/);
  });

  it("renders its resolved variant as data-variant, primary by default", () => {
    render(
      <>
        <Button>Save</Button>
        <Button variant="secondary">Cancel</Button>
        <ButtonLink href="/x">Go</ButtonLink>
      </>,
    );
    expect(screen.getByRole("button", { name: "Save" }).dataset.variant).toBe("primary");
    expect(screen.getByRole("button", { name: "Cancel" }).dataset.variant).toBe("secondary");
    expect(screen.getByRole("link", { name: "Go" }).dataset.variant).toBe("primary");
  });

  it("applies disabled attributes correctly", () => {
    render(<Button disabled>Disabled Action</Button>);
    const btn = screen.getByRole("button", { name: "Disabled Action" });
    expect(btn).toHaveProperty("disabled", true);
  });

  it("danger and the deprecated destructive alias share the danger fill", () => {
    render(
      <>
        <Button variant="danger">Delete</Button>
        <Button variant="destructive">Remove</Button>
      </>,
    );
    for (const name of ["Delete", "Remove"]) {
      expect(screen.getByRole("button", { name }).className).toContain("bg_status.danger.solid");
    }
  });

  it("asChild styles the child element instead of rendering a button", () => {
    render(
      <Button asChild>
        <a href="/goals">Add a goal</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Add a goal" });
    expect(link.className).toContain("bg_primary.solid");
  });

  it("link variant keeps no control height, padding or border, so its words sit on the page edge", () => {
    for (const size of ["sm", "md", "lg"] as const) {
      const { unmount } = render(
        <Button size={size} variant="link">
          Learn more
        </Button>,
      );
      const cls = screen.getByRole("button", { name: "Learn more" }).className;
      expect(cls).toContain("min-h_0");
      expect(cls).toContain("px_0");
      unmount();
    }
  });

  it("link variant is underlined at rest, not only on hover (text-controls audit)", () => {
    // A touch screen never hovers, so an action set as bare coloured text gave no cue there.
    render(<Button variant="link">Add earlier months</Button>);
    const cls = screen.getByRole("button", { name: "Add earlier months" }).className;
    expect(cls).toContain("td_underline");
    expect(cls).not.toContain("hover:td_underline");
    expect(cls).toContain("hover:td-t_2px");
  });

  it("link variant gives touch screens a 44px hit area without growing (P16)", () => {
    render(<Button variant="link">See how it has changed</Button>);
    const cls = screen.getByRole("button", { name: "See how it has changed" }).className;
    const coarse = "[@media_(pointer:_coarse)]";
    // The visible box stays inline (no min height); an invisible ::before takes the touch.
    expect(cls).toContain(`${coarse}:min-h_0`);
    expect(cls).toContain(`${coarse}:before:h_touch`);
    expect(cls).toContain(`${coarse}:before:pos_absolute`);
    expect(cls).toContain("pos_relative");
  });

  it("link variant drops the extended hit area where a neighbouring target is close", () => {
    // Stacked link buttons, links in running text and lists of links sit a line apart, so a 44px
    // area would cover the neighbour's text and steal its taps. A lone link button keeps it.
    render(
      <p>
        Read <Button variant="link">the terms</Button> first.
      </p>,
    );
    const cls = screen.getByRole("button", { name: "the terms" }).className;
    const coarse = "[@media_(pointer:_coarse)]";
    expect(cls).toContain(`${coarse}:before:h_touch`);
    for (const selector of [
      "[p_&,_label_&,_span_>_&,_figcaption_&,_blockquote_&]",
      '[[data-variant="link"]_+_&]',
      '[&:has(+_[data-variant="link"])]',
      "[li:has(+_li)_>_&,_li_+_li_>_&]",
    ]) {
      expect(cls).toContain(`${coarse}:${selector}:before:content_none`);
    }
  });

  it("a disabled button uses the subtle fill in dark, not the darkest step (P29)", () => {
    render(<Button disabled>Save</Button>);
    const cls = screen.getByRole("button", { name: "Save" }).className;
    expect(cls).toContain("bg_surface.sunken");
    expect(cls).toMatch(/dark:bg_surface\.subtle/);
    expect(cls).toMatch(/systemDark:bg_surface\.subtle/);
  });

  it("renders no wrapper span unless pending", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button").querySelector("span")).toBeNull();
  });

  it("a pending asChild link ignores clicks and exposes busy state", () => {
    const onClick = vi.fn();
    render(
      <Button asChild onClick={onClick} pending>
        <a href="/goals">Add a goal</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Add a goal" });
    expect(link.getAttribute("aria-busy")).toBe("true");
    expect(link.querySelector("[aria-hidden='true']")).toBeNull();
    // Enter on a focused anchor is dispatched by the browser as a click, so a guarded click
    // handler covers both.
    const notPrevented = fireEvent.click(link);
    expect(notPrevented).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
  });

  describe("pending", () => {
    it("sets aria-busy and aria-disabled, keeps the label and stays focusable", () => {
      render(<Button pending>Save changes</Button>);
      const btn = screen.getByRole("button", { name: "Save changes" });
      expect(btn.getAttribute("aria-busy")).toBe("true");
      expect(btn.getAttribute("aria-disabled")).toBe("true");
      expect(btn).toHaveProperty("disabled", false);
      expect(btn.querySelector("[aria-hidden='true']")).not.toBeNull();
    });

    it("ignores clicks while pending and resumes after", () => {
      const onClick = vi.fn();
      const { rerender } = render(
        <Button onClick={onClick} pending>
          Save changes
        </Button>,
      );
      fireEvent.click(screen.getByRole("button"));
      expect(onClick).not.toHaveBeenCalled();
      rerender(<Button onClick={onClick}>Save changes</Button>);
      const btn = screen.getByRole("button");
      expect(btn.getAttribute("aria-busy")).toBeNull();
      expect(btn.querySelector("[aria-hidden='true']")).toBeNull();
      fireEvent.click(btn);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("renders saved state with tick icon and disables clicks", () => {
      const onClick = vi.fn();
      render(
        <Button onClick={onClick} saved>
          Save balance
        </Button>,
      );
      const btn = screen.getByRole("button", { name: "Save balance" });
      expect(btn.getAttribute("data-saved")).toBe("true");
      expect(btn.querySelector("svg polyline")).not.toBeNull();
      fireEvent.click(btn);
      expect(onClick).not.toHaveBeenCalled();
    });

    it("keeps the label in place (transparent) under the saved overlay so the width holds", () => {
      render(<Button saved>Save balance</Button>);
      const btn = screen.getByRole("button", { name: "Save balance" });
      const label = within(btn).getByText("Save balance");
      expect(label.closest("[aria-hidden='true']")).toBeNull();
      const overlay = within(btn).getByText("Saved");
      expect(overlay.closest("[aria-hidden='true']")).not.toBeNull();
    });

    it("announces the saved label politely when the save lands", () => {
      vi.useFakeTimers();
      try {
        const { rerender } = render(<Button saved={false}>Save balance</Button>);
        const status = screen.getByRole("status");
        expect(status.textContent).toBe("");

        rerender(<Button saved>Save balance</Button>);
        act(() => {
          vi.runOnlyPendingTimers();
        });
        expect(status.textContent).toBe("Saved");

        rerender(<Button saved={false}>Save balance</Button>);
        act(() => {
          vi.runOnlyPendingTimers();
        });
        expect(status.textContent).toBe("");
      } finally {
        vi.useRealTimers();
      }
    });

    it("announces the saved label beside an asChild link and guards its clicks", () => {
      vi.useFakeTimers();
      try {
        const onClick = vi.fn();
        const { rerender } = render(
          <Button asChild onClick={onClick} saved={false}>
            <a href="/accounts">Save balance</a>
          </Button>,
        );
        const status = screen.getByRole("status");
        expect(status.textContent).toBe("");

        rerender(
          <Button asChild onClick={onClick} saved>
            <a href="/accounts">Save balance</a>
          </Button>,
        );
        act(() => {
          vi.runOnlyPendingTimers();
        });
        expect(status.textContent).toBe("Saved");
        const link = screen.getByRole("link", { name: "Save balance" });
        expect(link.getAttribute("data-saved")).toBe("true");
        expect(link.contains(status)).toBe(false);
        fireEvent.click(link);
        expect(onClick).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it("adds no live region to a button that never confirms saves", () => {
      render(<Button>Save balance</Button>);
      expect(screen.queryByRole("status")).toBeNull();
    });
  });
});

describe("IconButton", () => {
  it.each(["sm", "md", "lg"] as const)("%s: takes no side padding, so it stays square", (size) => {
    render(
      <IconButton label="Add" size={size}>
        x
      </IconButton>,
    );
    const classes = screen.getByRole("button", { name: "Add" }).className.split(" ");
    expect(classes.filter((c) => c.startsWith("px_"))).toEqual(["px_0"]);
  });

  it("uses label as the accessible name and forwards clicks", () => {
    const onClick = vi.fn();
    render(
      <IconButton label="Close dialog" onClick={onClick}>
        <svg aria-hidden="true" />
      </IconButton>,
    );
    const btn = screen.getByRole("button", { name: "Close dialog" });
    expect(btn.getAttribute("aria-label")).toBe("Close dialog");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("defaults to ghost and md, and supports pending", () => {
    render(
      <IconButton label="Refresh" pending>
        <svg aria-hidden="true" />
      </IconButton>,
    );
    const btn = screen.getByRole("button", { name: "Refresh" });
    expect(btn.className).toContain("w_density.control.lg");
    expect(btn.getAttribute("aria-busy")).toBe("true");
  });

  it("requires a label at the type level", () => {
    // @ts-expect-error label is required
    const element = <IconButton>x</IconButton>;
    expect(element).toBeDefined();
  });
});

describe("ButtonLink", () => {
  it("renders an anchor with href and button styles", () => {
    render(<ButtonLink href="/goals">Add a goal</ButtonLink>);
    const link = screen.getByRole("link", { name: "Add a goal" });
    expect(link.getAttribute("href")).toBe("/goals");
    expect(link.className).toContain("bg_primary.solid");
  });

  it("styles a custom link component through asChild", () => {
    render(
      <ButtonLink asChild variant="secondary">
        <a href="/debt">Go to debt</a>
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: "Go to debt" });
    expect(link.className).toContain("bg_surface.subtle");
  });

  it("dangerSubtle is an unfilled danger control (owner item 25)", () => {
    render(<Button variant="dangerSubtle">Delete debt</Button>);
    expect(screen.getByRole("button", { name: "Delete debt" }).dataset.variant).toBe(
      "dangerSubtle",
    );
  });
});

describe("Button with no onClick", () => {
  it("can be clicked without an error", () => {
    const errors: Array<unknown> = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    try {
      render(<Button>Save</Button>);
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    } finally {
      window.removeEventListener("error", onError);
    }
    expect(errors).toEqual([]);
  });

  it("gives an asChild link the primary data-variant by default", () => {
    render(
      <Button asChild>
        <a href="/next">Next</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Next" }).getAttribute("data-variant")).toBe("primary");
  });
});

const outer = (variant: "primary" | "secondary" | "outline") => buttonRecipe.raw({ variant });

describe("Button surface (app redesign 2.5)", () => {
  // The redesign's layers are the web app's look only (app-look.css, on `data-variant`).
  const APP = ':where([data-look="app"]) :is(button, a)[data-variant]:where(';

  it("keeps the marketing buttons plain outside the web app", () => {
    expect(outer("primary").boxShadow).toBe("raised");
    expect(outer("primary").backgroundImage).toBeUndefined();
    expect(outer("outline").backgroundImage).toBeUndefined();
    expect(outer("secondary").boxShadow).toBeUndefined();
  });

  it("lights the filled primary from the top, with its own shadow and no grain", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("data-variant")).toBe(
      "primary",
    );
    expect(appLookRule(`${APP}[data-variant="primary"]) {`)).toEqual({
      "background-image": "var(--gradients-button-primary)",
      "box-shadow": "var(--shadows-button-primary)",
    });
    expect(materialGradients.buttonPrimary.value.base).toBe(
      "linear-gradient(180deg, color-mix(in oklab, {colors.text.onContrast} 12%, transparent), transparent 60%)",
    );
  });

  it("outline and secondary: the standard grain over a card-coloured top light, lit edge", () => {
    expect(appLookRule(`${APP}[data-variant="secondary"], [data-variant="outline"]) {`)).toEqual({
      "background-image": "var(--grain-standard, none), var(--gradients-button-outline)",
      "box-shadow": "var(--shadows-button-outline)",
    });
    expect(materialGradients.buttonOutline.value.base).toBe(
      "linear-gradient(180deg, color-mix(in oklab, {colors.surface.card} 70%, transparent), transparent)",
    );
  });

  it("drops the layers when disabled, in forced colours and in print", () => {
    expect(appLookRule(":is(button, a)[data-variant]:where(:disabled, [disabled])")).toEqual({
      "background-image": "none",
    });
    for (const media of ["@media (forced-colors: active)", "@media print"]) {
      expect(
        appLookRule(`${APP}[data-variant="primary"], [data-variant="secondary"]`, media),
      ).toEqual({
        "background-image": "none",
      });
    }
  });
});

describe("the lift on hover", () => {
  it("needs a pointer that can hover, so a tap never leaves a button raised", () => {
    const motion = buttonRecipe.raw()._motionSafe;
    expect(motion).not.toHaveProperty("_hover");
    expect(motion?.["@media (hover: hover) and (pointer: fine)"]).toEqual({
      _hover: { transform: "translateY(-2px)" },
    });
  });
});
