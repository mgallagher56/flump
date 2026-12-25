import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentType, PropsWithChildren } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetRememberedRootUser } from "~/hooks/useRootUser";
import { normalizeProfile } from "~/hooks/useUserProfile";
import { InExample } from "~/testUtils/inExample";
import { AreaPages } from "./AreaPages";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (path: string, signedIn = true, wrapper?: ComponentType<PropsWithChildren>) => {
  const root = signedIn
    ? {
        user: { id: "user-1" },
        userProfile: normalizeProfile({
          id: "profile-1",
          userId: "user-1",
          enabledPages: ["budget", "savings", "pension"],
          createdAt: "2026-11-01T09:00:00.000Z",
          updatedAt: "2026-11-19T09:00:00.000Z",
        }),
      }
    : { user: null };
  render(
    <RouterProvider
      router={createMemoryRouter(
        [{ id: "root", path: "*", element: <AreaPages />, loader: () => root }],
        { initialEntries: [path], hydrationData: { loaderData: { root } } },
      )}
    />,
    { wrapper },
  );
};
const row = () => screen.queryByRole("navigation");
const current = () => row()?.querySelector('[aria-current="page"]')?.getAttribute("href");

describe("AreaPages", () => {
  beforeEach(resetRememberedRootUser);

  it("on tablets steps aside for the open menu, and shows beside its icons", () => {
    show("/app/pension");
    expect(row()?.className).toContain("html:not([data-side-menu-rail])_&]:d_none");
    expect(row()?.className.split(" ")).not.toContain("d_none");
    expect(current()).toBe("/app/pension");
  });

  it("lists Tools and guides only beside the icons, marking the help page and not its parent", () => {
    show("/learn/help");
    expect(row()?.className.split(" ")).toContain("d_none");
    expect(row()?.className).toContain("html[data-side-menu-rail]_&]:d_block");
    const links = within(screen.getByRole("navigation")).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/tools",
      "/learn",
      "/learn/help",
    ]);
    expect(current()).toBe("/learn/help");
  });

  it("draws nothing outside an area", () => {
    show("/");
    expect(row()).toBeNull();
  });

  it.each(["/app/profile", "/app/settings"])(
    "%s has the Profile and Settings row at every width",
    (path) => {
      show(path);
      const links = within(screen.getByRole("navigation")).getAllByRole("link");
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        "/app/profile",
        "/app/settings",
      ]);
      expect(row()?.className).not.toContain("d_none");
      expect(current()).toBe(path);
    },
  );

  it("has no Profile and Settings row in an example, or signed out", () => {
    show("/app/settings", true, InExample);
    expect(row()).toBeNull();
    cleanup();
    resetRememberedRootUser();
    show("/app/settings", false);
    expect(row()).toBeNull();
  });

  it("has no row in Tools and guides for somebody signed out", () => {
    show("/tools", false);
    expect(row()).toBeNull();
  });
});
