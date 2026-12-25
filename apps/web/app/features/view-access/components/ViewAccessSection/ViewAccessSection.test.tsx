import type { ViewAccessDto, ViewAccessListResponse } from "@flump/api-contract";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLoaderData } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import { ENDED_ACCESS, OPEN_ACCESS, WAITING_ACCESS } from "../../fixtures";
import type { ViewAccessActionData, ViewAccessState } from "../../viewAccess";
import { ViewAccessSection } from "./ViewAccessSection";

// The global test setup stubs useFetcher; these writes need a real one.
vi.mock("react-router", async () => await vi.importActual("react-router"));

function Loaded() {
  const { viewAccess } = useLoaderData<{ viewAccess: ViewAccessState }>();
  return <ViewAccessSection viewAccess={viewAccess} />;
}

const read = (rows: Array<ViewAccessDto> | null) => {
  const viewAccess: ViewAccessListResponse | null = rows && { items: rows, taxYears: [] };
  return { viewAccess };
};

/** The section on what Settings last read: `after` once something was sent. */
const show = (
  items: Array<ViewAccessDto> | null,
  features: RolloutFeatures = ["viewAccess"],
  answer?: (id: string) => ViewAccessActionData,
  after = items,
) => {
  const sent: Array<Array<FormDataEntryValue | null>> = [];
  let now = items;
  const router = createMemoryRouter(
    [
      {
        id: "section",
        path: "/",
        loader: () => read(sent.length > 0 ? after : now),
        element: (
          <RolloutFeaturesContext.Provider value={features}>
            <Loaded />
          </RolloutFeaturesContext.Provider>
        ),
        action: async ({ request }: { request: Request }) => {
          const form = await request.formData();
          sent.push([form.get("intent"), form.get("id")]);
          return answer?.(String(form.get("id"))) ?? null;
        },
      },
    ],
    { hydrationData: { loaderData: { section: read(items) } } },
  );
  const { container } = render(<RouterProvider router={router} />);
  return {
    sent,
    container,
    answerWith: (rows: typeof items) => {
      now = rows;
    },
  };
};
const stopped = (id: string): ViewAccessActionData => ({ ok: true, done: "stopped", id });

describe("<ViewAccessSection />", () => {
  it.each([
    ["the area is off and nothing was given", [], []],
    ["the flags are not known and nothing was given", [], null],
  ] as const)("shows nothing when %s", (_name, items, features) => {
    const { container } = show([...items], features && [...features]);
    expect(container.textContent).toBe("");
  });

  it("says who can look, until when, at what, and the days they looked", () => {
    show([OPEN_ACCESS]);
    const row = screen.getByRole("heading", { level: 3, name: "sam@example.com" }).closest("li");
    for (const words of [
      "An accountant",
      "They can look until 25 March 2027",
      "They first looked on 27 December 2026 and last looked on 4 January 2027.",
      "Your pay and pension payments",
      "Your budget",
      "Tax records for 2026/27",
    ]) {
      expect(row?.textContent).toContain(words);
    }
  });

  it("offers giving, changing and the viewer's list while the area is on", () => {
    show([OPEN_ACCESS]);
    expect(screen.getByRole("link", { name: "Give view-only access" }).getAttribute("href")).toBe(
      "/app/view-access/give",
    );
    expect(
      screen.getByRole("link", { name: "Change access for sam@example.com" }).getAttribute("href"),
    ).toBe(`/app/view-access/${OPEN_ACCESS.id}`);
    expect(
      screen.getByRole("link", { name: "See finances shared with you" }).getAttribute("href"),
    ).toBe("/view");
  });

  it("keeps the list and Stop, and nothing else, while the area is off", () => {
    show([OPEN_ACCESS], []);
    expect(screen.getByRole("button", { name: "Stop access for sam@example.com" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stops in one press, asks nothing, and says so once the row is gone", async () => {
    const { sent } = show([WAITING_ACCESS], ["viewAccess"], stopped, []);
    expect(screen.getByText(/Waiting for them to open the link/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stop access for jo@example.org" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    const words = "Access for jo@example.org has stopped. The link no longer works.";
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain(words));
    expect(document.activeElement?.textContent).toContain(words);
    expect(sent).toEqual([["view-access-stop", WAITING_ACCESS.id]]);
    expect(screen.getByText("Nobody has view-only access to your finances.")).toBeTruthy();
  });

  it("still says it has stopped while the area is off and nothing is left", async () => {
    show([WAITING_ACCESS], [], stopped, []);
    fireEvent.click(screen.getByRole("button", { name: "Stop access for jo@example.org" }));
    expect(await screen.findByText(/has stopped/)).toBeTruthy();
  });

  it("says on the row when it could not be stopped", async () => {
    show([OPEN_ACCESS], ["viewAccess"], () => ({
      ok: false,
      problem: "other",
      error: "It may still be open.",
    }));
    fireEvent.click(screen.getByRole("button", { name: "Stop access for sam@example.com" }));
    const alert = await screen.findByRole("alert");
    expect(alert.closest("li")?.textContent).toContain("sam@example.com");
  });

  it("keeps ended access folded away, with no buttons", () => {
    show([ENDED_ACCESS]);
    expect(screen.queryByText("Ended on 30 November 2026")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Access that has ended/ }));
    const row = screen.getByText("Ended on 30 November 2026").closest("li");
    expect(row?.textContent).toContain("They could see:");
    expect(row?.textContent).toContain("Email address removed");
    expect(row && within(row).queryByRole("button")).toBeNull();
  });

  it.each([[["viewAccess"]], [[]]] as const)(
    "says when the list could not be read, and reads it again, with these areas on: %j",
    async (features) => {
      const { answerWith } = show(null, [...features]);
      expect(screen.getByRole("alert").textContent).toContain("could not load who can look");
      answerWith([OPEN_ACCESS]);
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByRole("heading", { name: "sam@example.com" })).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
      await waitFor(() => expect(document.activeElement?.textContent).toContain("sam@example.com"));
      expect(document.activeElement).not.toBe(document.body);
    },
  );
});
