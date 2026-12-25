import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { HelpArticlePage } from "./HelpArticlePage";

vi.mock("../../motion/useGsapMoment", () => ({ useGsapMoment: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
});

const renderAt = (id: string, areas: ReadonlyArray<string> = ["accountsList", "budget"]) => {
  vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["helpCentre", ...areas]);
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/help/${id}`]}>
        <Routes>
          <Route element={<HelpArticlePage />} path="/help/:article" />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
};

const h1 = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("HelpArticlePage", () => {
  it("shows the article, where it sits and its page title", async () => {
    renderAt("add-a-bill");
    expect(h1()).toBe("Add a bill or a regular cost");
    const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumb" }));
    expect(crumbs.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/help",
      "/help#budget",
    ]);
    const topics = within(screen.getByRole("navigation", { name: "Help topics" }));
    expect(topics.getByRole("link", { current: "page" }).textContent).toBe(h1());
    await waitFor(() => expect(document.title).toBe("Add a bill or a regular cost | Flump help"));
    expectPageRules(screen.getByRole("main"), { projectionNotices: 0 });
  });

  it("links each part of the page to a place that is there", () => {
    const { container } = renderAt("add-a-bill");
    const parts = within(screen.getByRole("navigation", { name: "On this page" }));
    const targets = parts.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(targets).toEqual(["#steps", "#questions", "#next"]);
    expect(targets.filter((target) => !container.querySelector(target))).toEqual([]);
  });

  it("links on only to articles whose area is open", () => {
    renderAt("add-a-bill");
    const next = within(screen.getByRole("region", { name: "Next" }));
    expect(next.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/help/change-your-breathing-room",
    ]);
  });

  it("finds the article however its address is typed", () => {
    renderAt("Add-A-Bill");
    expect(h1()).toBe("Add a bill or a regular cost");
  });

  it.each([
    ["no such article", "no-such-article"],
    ["an area that is not open", "see-your-take-home-pay"],
  ])("answers as a page that is not there: %s", (_name, id) => {
    renderAt(id);
    expect(h1()).toBe("We cannot find that page");
  });
});
