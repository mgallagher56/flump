import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { StoreBadgeList } from "./StoreBadgeList";

describe("StoreBadgeList", () => {
  it.each(["full", "compact"] as const)(
    "shows both stores at one height, Apple's first, with nothing to press (%s)",
    (size) => {
      render(<StoreBadgeList size={size} />);
      const list = screen.getByRole("list", { name: "App stores" });
      const pictures = within(list).getAllByRole("img");
      expect(pictures.map((img) => img.getAttribute("alt"))).toEqual([
        "App Store, coming soon",
        "Google Play, coming soon",
      ]);
      expect(pictures[1]?.className).toBe(pictures[0]?.className);
      expect(screen.queryAllByRole("link")).toHaveLength(0);
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      expect(screen.getByText("Coming soon to both stores.")).toBeDefined();
    },
  );
});
