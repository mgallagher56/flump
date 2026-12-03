import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

const loaderData = vi.hoisted(() => ({ value: { outcome: "unusable" as string } }));

vi.mock("react-router", async () => ({
  ...(await vi.importActual<object>("react-router")),
  useLoaderData: () => loaderData.value,
  useActionData: () => undefined,
  useNavigation: () => ({ state: "idle" }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  Form: ({ children, ...props }: { children: ReactNode }) => <form {...props}>{children}</form>,
}));

import HouseholdJoinRoute from "./household.join._index";

describe("household join outcome rendering", () => {
  it.each([
    { outcome: "unusable", heading: "This link cannot be used" },
    { outcome: "already", heading: "You are already in a household" },
    { outcome: "busy", heading: "We could not check this link" },
  ] as const)(
    "uses the still, figure-free not-found-app picture with no orbs on the $outcome outcome",
    ({ outcome, heading }) => {
      loaderData.value = { outcome };
      const { container } = render(<HouseholdJoinRoute />);
      expect(screen.getByRole("heading", { level: 1, name: heading })).toBeDefined();
      const svg = container.querySelector('svg[data-variant="document"]');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute("data-scene")).toBe("not-found-app");
      expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
      const drawnText = [...(svg?.querySelectorAll("text") ?? [])].map((t) => t.textContent);
      expect(drawnText).toEqual(["Where next?", "Home", "Accounts"]);
      expect(drawnText).not.toContain("Example");
      expect(container.querySelectorAll("[data-orb-tone]")).toHaveLength(0);
    },
  );
});
