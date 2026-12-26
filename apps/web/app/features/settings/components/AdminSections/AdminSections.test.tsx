import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, createRoutesStub, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { AdminSections } from "./AdminSections";

vi.mock("react-router", async () => await vi.importActual("react-router"));

describe("<AdminSections />", () => {
  it("links to the feedback inbox and the rollout page", async () => {
    const Stub = createRoutesStub([{ path: "/", Component: AdminSections }]);
    render(<Stub initialEntries={["/"]} />);
    const inbox = await screen.findByRole("link", { name: "Open feedback inbox" });
    expect(inbox.getAttribute("href")).toBe("/app/feedback");
    expect(screen.getByRole("link", { name: "Manage rollout" }).getAttribute("href")).toBe(
      "/app/features",
    );
  });

  it.each([
    ["the counts it was given", [], true],
    ["that they could not be read", null, true],
    ["nothing of them when they were not asked for", undefined, false],
  ])("shows what each advert brought: %s", async (_name, advertReport, isShown) => {
    const router = createMemoryRouter([
      {
        path: "/",
        element: <AdminSections {...(advertReport !== undefined && { advertReport })} />,
      },
    ]);
    render(<RouterProvider router={router} />);
    await screen.findByRole("link", { name: "Manage rollout" });
    if (isShown) {
      expect(await screen.findByRole("heading", { name: "Adverts" })).toBeDefined();
    } else {
      expect(screen.queryByRole("heading", { name: "Adverts" })).toBeNull();
    }
  });

  it("has the legal change emails section, wired to the settings action", async () => {
    const submitted: Array<Record<string, FormDataEntryValue>> = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: AdminSections,
        action: async ({ request }) => {
          submitted.push(Object.fromEntries(await request.formData()));
          return {
            intent: "legal-notices",
            ok: true,
            result: {
              document: "terms",
              version: "0.2",
              effectiveFrom: "2026-12-25",
              summary: "A change.",
              mailConfigured: true,
              dryRun: true,
              pending: 3,
              sent: 0,
              skipped: 0,
              failed: 0,
              remaining: 3,
            },
          };
        },
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    fireEvent.click(await screen.findByRole("button", { name: "Check who gets it" }));
    expect(await screen.findByRole("button", { name: "Send to 3 people" })).toBeDefined();
    expect(submitted).toEqual([{ intent: "legal-notices", document: "terms", dryRun: "true" }]);
  });
});
