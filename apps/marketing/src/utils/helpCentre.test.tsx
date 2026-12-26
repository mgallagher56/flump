import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { buildSitemap, canonicalLinkTag } from "../../server/sitemap";
import App from "../App";
import { eagerPages } from "../eagerPages";
import { pageForPath } from "../pageSet";
import { resolveStatus } from "../routes";
import { sitePaths } from "./sitePaths";
import { realPaths } from "./toolSlugs";

vi.mock("../motion/useGsapMoment", () => ({ useGsapMoment: vi.fn() }));

const AREAS = [
  "accountsList",
  "checkIn",
  "netWorthHistory",
  "budget",
  "pay",
  "selfAssessment",
  "workLog",
  "savings",
  "savingsGoals",
  "pension",
  "retirement",
  "debt",
  "mortgage",
  "connectAi",
  "imports",
  "appColours",
  "plus",
];
const SITE = "https://flump.example";

afterEach(() => {
  vi.unstubAllGlobals();
});

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App pages={eagerPages} />
    </MemoryRouter>,
  );
const h1 = () => screen.getByRole("heading", { level: 1 }).textContent;
const helpLinks = () => document.querySelectorAll('a[href^="/help"]').length;

describe("the help centre's switch", () => {
  it.each([null, [], AREAS])("keeps every page and link out while it is off: %j", (list) => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", list);
    expect(sitePaths().filter((path) => path.startsWith("/help"))).toEqual([]);
    for (const path of ["/help", "/help/add-a-bill"]) {
      expect(resolveStatus(path)).toBe(404);
      expect(pageForPath(path)).toBe("NotFoundPage");
      const { unmount } = renderAt(path);
      expect(h1()).toBe("We cannot find that page");
      unmount();
    }
    for (const path of ["/contact", "/features"]) {
      const { unmount } = renderAt(path);
      expect(helpLinks()).toBe(0);
      fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
      expect(screen.getByRole("dialog").querySelector('a[href="/contact"]')).not.toBeNull();
      expect(helpLinks()).toBe(0);
      unmount();
    }
  });

  it("opens the first page and an address for every article once it is on", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["helpCentre", ...AREAS]);
    const paths = ["/help", ...HELP_ARTICLES.map((article) => `/help/${article.id}`)];
    expect(sitePaths().filter((path) => path.startsWith("/help"))).toEqual(paths);
    expect(pageForPath("/Help/")).toBe("HelpPage");
    expect(pageForPath("/help/add-a-bill?from=app")).toBe("HelpArticlePage");
    expect(resolveStatus("/help/add-a-bill/")).toBe(200);
    expect(resolveStatus("/help/no-such-article")).toBe(404);
    expect(buildSitemap(SITE)).toContain(`<loc>${SITE}/help/add-a-bill</loc>`);
    expect(canonicalLinkTag(SITE, "/help/Add-A-Bill?x=1")).toContain(`${SITE}/help/add-a-bill`);
  });

  it("marks Help as the page on the help home and as the section on an article", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["helpCentre", ...AREAS]);
    const current = ["/help", "/help/add-a-bill"].map((path) => {
      const { unmount } = renderAt(path);
      const primary = screen.getByRole("navigation", { name: "Primary" });
      const value = primary.querySelector('a[href="/help"]')?.getAttribute("aria-current");
      unmount();
      return value;
    });
    expect(current).toEqual(["page", "true"]);
  });

  it("keeps the articles out of the list every page loads", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["helpCentre", ...AREAS]);
    expect(realPaths().filter((path) => path.startsWith("/help"))).toEqual(["/help"]);
  });

  it("gives an article no address while its own area is closed", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["helpCentre"]);
    expect(resolveStatus("/help/add-a-bill")).toBe(404);
    expect(resolveStatus("/help/set-up-flump")).toBe(200);
  });

  it("links to it from the menu, the footer, Contact and the features page", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["helpCentre", ...AREAS]);
    for (const path of ["/contact", "/features"]) {
      const { unmount } = renderAt(path);
      expect(screen.getByRole("main").querySelectorAll('a[href="/help"]')).toHaveLength(1);
      expect(screen.getByRole("contentinfo").querySelectorAll('a[href="/help"]')).toHaveLength(1);
      const primary = screen.getByRole("navigation", { name: "Primary" });
      expect(primary.querySelectorAll('a[href="/help"]')).toHaveLength(1);
      fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
      const drawer = screen.getByRole("navigation", { name: "Mobile navigation" });
      expect(drawer.querySelectorAll('a[href="/help"]')).toHaveLength(1);
      unmount();
    }
  });
});
