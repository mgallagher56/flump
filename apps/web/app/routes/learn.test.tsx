import { getLearnGuide, LEARN_GUIDES, LEARN_NOTICE, LEARN_SLUGS } from "@repo/ui/learn";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { guideMeta, LearnGuidePage, loader } from "./learn.$slug";
import LearnIndex, { LEARN_INDEX_META } from "./learn._index";
import MoneyHelpPage, { MONEY_HELP_META } from "./learn.help";

vi.mock("react-router", async (importOriginal) => ({
  redirect: (await importOriginal<typeof import("react-router")>()).redirect,
  useLoaderData: vi.fn(),
  // The signed-out footer reads the beta mode from the root data; none here.
  useRouteLoaderData: () => undefined,
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a className={className} href={to}>
      {children}
    </a>
  ),
}));

import { useLoaderData } from "react-router";

// The real class: the mock above keeps only what the page uses.
const { RouterContextProvider } =
  await vi.importActual<typeof import("react-router")>("react-router");

const load = (slug: string, search = "") => {
  const request = new Request(`http://localhost/learn/${slug}${search}`);
  return loader({
    request,
    url: new URL(request.url),
    pattern: "/learn/:slug",
    params: { slug },
    context: new RouterContextProvider(),
  });
};

/** The Response a loader throws; fails when it returns instead. */
const thrownBy = (slug: string, search = ""): Response => {
  try {
    load(slug, search);
  } catch (error: unknown) {
    if (error instanceof Response) {
      return error;
    }
    throw error;
  }
  throw new Error("expected the loader to throw a Response");
};

describe("money guides routes", () => {
  it("lists every guide on the index, under the one h1, with the guidance line", () => {
    render(<LearnIndex />);
    expect(screen.getByRole("heading", { level: 1, name: "Money guides" })).toBeDefined();
    const list = screen.getByRole("list", { name: "Money guides" });
    expect(
      within(list)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(LEARN_GUIDES.map((g) => g.title));
    expect(screen.getByText(LEARN_NOTICE)).toBeDefined();
  });

  it("counts opening a guide by its slug only", () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    try {
      vi.mocked(useLoaderData).mockReturnValue(load("understanding-debt"));
      render(<LearnGuidePage />);
      expect(track.mock.calls).toEqual([["learn-open", { guide: "understanding-debt" }]]);
    } finally {
      Reflect.deleteProperty(window, "umami");
    }
  });

  it("titles the index and each guide for search and the browser tab", () => {
    expect(LEARN_INDEX_META).toContainEqual({ title: "Money guides | Flump" });
    const guide = getLearnGuide("understanding-debt");
    const tags = guideMeta(guide);
    expect(tags).toContainEqual({ title: "Understanding debt | Flump" });
    expect(tags).toContainEqual({ name: "description", content: guide.description });
    expect(guideMeta(undefined)).toEqual([{ title: "Guide not found | Flump" }]);
  });

  it.each(LEARN_SLUGS)("%s: back to all guides, the h1 and one line, then the guide", (slug) => {
    const data = load(slug);
    vi.mocked(useLoaderData).mockReturnValue(data);
    render(<LearnGuidePage />);
    const guide = getLearnGuide(slug);
    expect(screen.getByRole("heading", { level: 1, name: guide.title })).toBeDefined();
    expect(screen.getByRole("link", { name: "All guides" }).getAttribute("href")).toBe("/learn");
    expect(screen.getByText(guide.description)).toBeDefined();
    expect(
      screen.getByRole("heading", { level: 2, name: guide.sections[0]?.heading }),
    ).toBeDefined();
  });

  it("leaves out calculator links while the calculators area is not open to this person", () => {
    vi.mocked(useLoaderData).mockReturnValue(load("costs-that-build-up"));
    const { unmount } = render(<LearnGuidePage />);
    expect(screen.getByRole("region", { name: "Calculators for this topic" })).toBeDefined();
    unmount();
    render(
      <RolloutFeaturesContext.Provider value={["pay", "budget"]}>
        <LearnGuidePage />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.queryByRole("region", { name: "Calculators for this topic" })).toBeNull();
  });

  it("answers 404 for a slug that is not a guide", () => {
    expect(thrownBy("understanding-crypto").status).toBe(404);
  });

  it("moves a mixed-case link to the lowercase guide, keeping the query string", () => {
    const res = thrownBy("Understanding-Debt", "?utm_source=mail");
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("/learn/understanding-debt?utm_source=mail");
  });

  it("the help page has its own title, h1 and line, and no guide takes its address", () => {
    render(<MoneyHelpPage />);
    expect(MONEY_HELP_META).toContainEqual({ title: "Where to get help with money | Flump" });
    expect(
      screen.getByRole("heading", { level: 1, name: "Where to get help with money" }),
    ).toBeDefined();
    expect(LEARN_SLUGS).not.toContain("help");
  });
});
