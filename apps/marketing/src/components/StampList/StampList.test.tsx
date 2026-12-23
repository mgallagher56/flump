import { render, screen, within } from "@testing-library/react";
import { EyeOff, Lock } from "lucide-react";
import { describe, expect, it } from "vite-plus/test";
import { StampList } from "./StampList";

describe("StampList", () => {
  it("leads each line with one decorative teal stamp, in order, under the list's name", () => {
    render(
      <StampList
        aria-label="What you control"
        items={[
          { id: "hide", icon: EyeOff, text: "Names stay hidden." },
          { id: "lock", icon: Lock, text: "You can lock it." },
        ]}
      />,
    );
    const rows = within(screen.getByRole("list", { name: "What you control" })).getAllByRole(
      "listitem",
    );
    expect(rows.map((row) => row.textContent)).toEqual(["Names stay hidden.", "You can lock it."]);
    for (const row of rows) {
      const stamps = row.querySelectorAll("[data-tile-tone]");
      expect(stamps).toHaveLength(1);
      expect(stamps[0]?.getAttribute("data-tile-tone")).toBe("teal");
      expect(stamps[0]?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("sets the items in columns on wide screens only when asked to run across", () => {
    const items = [{ id: "hide", icon: EyeOff, text: "Names stay hidden." }];
    const { rerender } = render(<StampList items={items} />);
    expect(screen.getByRole("list").className).not.toContain("lg:grid-af_column");
    rerender(<StampList items={items} layout="across" />);
    expect(screen.getByRole("list").className).toContain("lg:grid-af_column");
  });
});
