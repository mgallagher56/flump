import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { SharingCard } from "./SharingCard";

describe("SharingCard", () => {
  it.each([
    ["shown", "eye", "check"],
    ["kept", "lock", "lock"],
  ] as const)("lists what is %s under its title, with a hidden %s and %s", (kind, top, line) => {
    const { container } = render(
      <SharingCard items={["How much you earn", "Your notes"]} kind={kind} title="A title" />,
    );
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("A title");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "How much you earn",
      "Your notes",
    ]);
    const icons = [...container.querySelectorAll("svg")];
    expect(icons.map((icon) => icon.classList.contains(`lucide-${top}`))[0]).toBe(true);
    expect(icons.slice(1).map((icon) => icon.classList.contains(`lucide-${line}`))).toEqual([
      true,
      true,
    ]);
    expect(icons.every((icon) => icon.closest('[aria-hidden="true"]') !== null)).toBe(true);
  });
});
