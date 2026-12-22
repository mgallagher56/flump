import type { PlusSharingResponse } from "@flump/api-contract";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLoaderData } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { PlusSharingActionData } from "~/features/plus/plusSharing";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { RolloutFeatures } from "~/utils/rollout";
import { PlusForTwoSection } from "./PlusForTwoSection";

// The global test setup stubs useFetcher; these writes need a real one.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const NOTHING: PlusSharingResponse = {
  paysForTwo: false,
  canMoveTo: [],
  secondPerson: null,
  invitation: null,
  paidForByOther: null,
};
const ON_SALE: RolloutFeatures = ["plus", "plusForTwo"];
const JOINED = { joinedAt: "2027-01-03T12:00:00.000Z", endsAt: null };
const LATER = "2027-01-16T12:00:00.000Z";

/** The section on what the route's loader last read, as Settings has it. */
function Loaded() {
  const { sharing } = useLoaderData<{ sharing: PlusSharingResponse | null }>();
  return <PlusForTwoSection sharing={sharing} />;
}

/** Each read after the first write answers `after`. */
const show = (
  sharing: Partial<PlusSharingResponse> | null,
  features: RolloutFeatures = ON_SALE,
  answer?: PlusSharingActionData,
  after = sharing,
) => {
  const sent: Array<FormDataEntryValue | null> = [];
  const read = (part: typeof sharing) => ({ sharing: part && { ...NOTHING, ...part } });
  const routes = [
    {
      id: "section",
      path: "/",
      loader: () => read(sent.length > 0 ? after : sharing),
      element: (
        <RolloutFeaturesContext.Provider value={features}>
          <Loaded />
        </RolloutFeaturesContext.Provider>
      ),
      action: async ({ request }: { request: Request }) => {
        sent.push((await request.formData()).get("intent"));
        return answer ?? null;
      },
    },
  ];
  const router = createMemoryRouter(routes, {
    hydrationData: { loaderData: { section: read(sharing) } },
  });
  const { container } = render(<RouterProvider router={router} />);
  return { sent, container };
};

/** The dialog's button: it has the same name as the one that opened it, and comes after it. */
const lastButton = (name: string) => {
  const button = screen.getAllByRole("button", { name }).at(-1);
  if (!button) {
    throw new Error(`no ${name} button`);
  }
  return button;
};

describe("<PlusForTwoSection />", () => {
  it.each<[string, Partial<PlusSharingResponse> | null, RolloutFeatures]>([
    ["somebody it has nothing to do with", {}, ON_SALE],
    ["everybody while Plus is off", { paysForTwo: true }, []],
    ["a plan that could move, while the plan for two is off", { canMoveTo: ["monthly"] }, ["plus"]],
    ["a failed read, while the plan for two is off", null, ["plus"]],
    ["a plan that could move, with the flags unknown", null, null],
  ])("shows nothing for %s", (_name, sharing, features) => {
    const { container } = show(sharing, features);
    expect(container.textContent).toBe("");
  });

  it("makes a link and shows it once", async () => {
    const link = "https://app.example/plus/join/abc";
    const { sent } = show(
      { paysForTwo: true },
      ON_SALE,
      { intent: "plus-create-link", ok: true, link, expiresAt: LATER },
      { paysForTwo: true, invitation: { expiresAt: LATER } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Make a link" }));
    const field = await screen.findByRole("textbox", { name: "Invitation link" });
    expect(field).toHaveProperty("value", link);
    expect(sent).toEqual(["plus-create-link"]);
  });

  it("says so when a link could not be made", async () => {
    show({ paysForTwo: true }, ON_SALE, { intent: "plus-create-link", ok: false, error: "No." });
    fireEvent.click(screen.getByRole("button", { name: "Make a link" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No.");
  });

  it("with the plan for two off, makes no new link but still cancels an open one", async () => {
    const { sent } = show({ paysForTwo: true, invitation: { expiresAt: LATER } }, ["plus"]);
    expect(screen.queryByRole("button", { name: /Make a/ })).toBeNull();
    expect(screen.queryByText(/A new link replaces it/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel link" }));
    await waitFor(() => expect(sent).toEqual(["plus-cancel-link"]));
  });

  it("says since when the place is taken and removes them after one check", async () => {
    const { sent } = show({ paysForTwo: true, secondPerson: JOINED }, ["plus"]);
    expect(screen.getByText(/since 3 January 2027/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Remove them" }));
    expect(sent).toEqual([]);
    expect(screen.getByText(/They keep Flump Plus from your plan for 14 days/)).toBeDefined();
    fireEvent.click(lastButton("Remove them"));
    await waitFor(() => expect(sent).toEqual(["plus-remove"]));
  });

  it("after a removal says when the place ends, with nothing more to press", () => {
    show({ paysForTwo: true, secondPerson: { ...JOINED, endsAt: LATER } });
    expect(screen.getByText(/Their place on your plan ends on 16 January 2027/)).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("lets the second person leave, even with the plan for two off", async () => {
    const { sent } = show({ paidForByOther: { endsAt: null } }, ["plus"]);
    expect(screen.getByText("Somebody else pays for your Flump Plus.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Leave their plan" }));
    fireEvent.click(lastButton("Leave their plan"));
    await waitFor(() => expect(sent).toEqual(["plus-leave"]));
  });

  it("says why a removal failed, and not again when the check is reopened", async () => {
    show({ paysForTwo: true, secondPerson: JOINED }, ON_SALE, {
      intent: "plus-remove",
      ok: false,
      error: "Not removed.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove them" }));
    fireEvent.click(lastButton("Remove them"));
    expect(await screen.findByText("Not removed.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Keep them" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove them" }));
    expect(screen.queryByText("Not removed.")).toBeNull();
  });

  it("says a plan for two has ended while somebody still has its place", () => {
    show({ secondPerson: JOINED, canMoveTo: ["monthly"] });
    expect(screen.getByText("Your plan for two has ended.")).toBeDefined();
    expect(screen.queryByText(/You pay\./)).toBeNull();
    expect(screen.getByRole("link", { name: "See Flump Plus for two" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Remove them" }));
    expect(screen.queryByText(/They keep Flump Plus/)).toBeNull();
  });

  it("shows both sides to somebody who pays for two and is on another plan", () => {
    show({ paysForTwo: true, secondPerson: JOINED, paidForByOther: { endsAt: null } });
    expect(screen.getByRole("button", { name: "Remove them" })).toBeDefined();
    expect(screen.getByText("Somebody else pays for your Flump Plus.")).toBeDefined();
  });

  it("points somebody who pays for one to the plan for two", () => {
    show({ canMoveTo: ["annual"] });
    expect(screen.getByRole("link", { name: "See Flump Plus for two" }).getAttribute("href")).toBe(
      "/app/plus",
    );
  });

  it("says when it could not be read", () => {
    show(null);
    expect(screen.getByText(/We could not load your plan for two/)).toBeDefined();
  });
});
