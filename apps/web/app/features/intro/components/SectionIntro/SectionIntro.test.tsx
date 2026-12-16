import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SectionIntro } from "./SectionIntro";

const renderIntro = (props: Partial<Parameters<typeof SectionIntro>[0]> = {}) => {
  const onSeen = vi.fn(async () => undefined);
  const onAction = vi.fn();
  render(
    <SectionIntro
      enabledPages={["accounts", "mortgage", "landlord"]}
      introsSeen={["tour"]}
      onAction={onAction}
      onSeen={onSeen}
      sections={["mortgage", "landlord"]}
      {...props}
    />,
  );
  return { onSeen, onAction };
};

describe("<SectionIntro />", () => {
  it("shows the first section due, with its heading, points and buttons", () => {
    renderIntro();
    const dialog = screen.getByRole("dialog", { name: "New to you: Property and mortgage" });
    expect(dialog.textContent).toContain("Your home and mortgage in one place");
    expect(dialog.textContent).toContain("See your equity month by month");
    expect(screen.getByTestId("section-intro-action").textContent).toBe("Add a mortgage");
    expect(screen.getByTestId("section-intro-close").textContent).toBe("Close");
  });

  it("Close saves it as seen, then the next section shows, and saves both", async () => {
    const { onSeen, onAction } = renderIntro();
    fireEvent.click(screen.getByTestId("section-intro-close"));
    expect(onSeen).toHaveBeenLastCalledWith(["tour", "mortgage"]);
    expect(onAction).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole("dialog", { name: "New to you: Landlord and buy to let" }),
      ).toBeDefined(),
    );
    fireEvent.click(screen.getByTestId("section-intro-action"));
    // Saved before the profile reloads: the list keeps the first one too.
    expect(onSeen).toHaveBeenLastCalledWith(["tour", "mortgage", "landlord"]);
    expect(onAction).toHaveBeenCalledWith("landlord");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows nothing for a switch that is off or an intro already seen", () => {
    renderIntro({ enabledPages: ["accounts"], sections: ["tax", "invoicing"] });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("skips a section seen before to the next one due", () => {
    renderIntro({ introsSeen: ["mortgage"] });
    expect(
      screen.getByRole("dialog", { name: "New to you: Landlord and buy to let" }),
    ).toBeDefined();
  });

  it("an empty list reads as the defaults: Property and mortgage is on", () => {
    renderIntro({ enabledPages: [], sections: ["mortgage"] });
    expect(screen.getByRole("dialog", { name: "New to you: Property and mortgage" })).toBeDefined();
  });

  it("a refused save leaves the intro closed and throws nothing", async () => {
    const onSeen = vi.fn(async () => {
      throw new Error("offline");
    });
    renderIntro({ onSeen, sections: ["mortgage"] });
    fireEvent.click(screen.getByTestId("section-intro-close"));
    await waitFor(() => expect(onSeen).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
