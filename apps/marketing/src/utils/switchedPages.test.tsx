import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { buildSitemap, canonicalLinkTag } from "../../server/sitemap";
import App from "../App";
import { Footer } from "../components/Footer/Footer";
import { Header } from "../components/Header/Header";
import { HomeFeatures } from "../components/HomeFeatures/HomeFeatures";
import { ThemeProvider } from "../context/ThemeContext";
import { eagerPages } from "../eagerPages";
import { pageForPath } from "../pageSet";
import { resolveStatus } from "../routes";
import { openFeatureGroups } from "./featureIndex";
import { openPages, SWITCHED_PAGES } from "./switchedPages";
import { realPaths, STATIC_PATHS } from "./toolSlugs";
import { pageKey } from "./visitCounting";

vi.mock("../motion/useGsapMoment", () => ({ useGsapMoment: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Every page that waits for a rollout switch, both ways and everywhere a visitor could meet it. Add
 * a row with each page: its switch, its h1 and its line on /features.
 */
const PAGES = [
  {
    path: "/features/self-employed",
    name: "Working for yourself",
    page: "SelfEmployedPage",
    switches: ["workLog"],
    h1: "Working for yourself",
    line: "work-log",
  },
  {
    path: "/features/group-expenses",
    name: "Group expenses",
    page: "GroupExpensesPage",
    switches: ["splitCosts"],
    h1: "Share costs with other people",
    line: "shared-costs",
  },
  {
    path: "/features/for-two",
    name: "A budget for two",
    page: "ForTwoPage",
    switches: ["household"],
    h1: "A budget for two",
    line: "budget-for-two",
  },
] as const;

const renderAt = (path: string, element: React.ReactNode) =>
  render(
    <HelmetProvider>
      <ThemeProvider>
        <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
      </ThemeProvider>
    </HelmetProvider>,
  );

/** The page's link in what was rendered, with the header's menu open, or undefined. */
const linkTo = (path: string, element: React.ReactNode) => {
  const { container, unmount } = renderAt("/", element);
  const menu = screen.queryByRole("button", { name: /open navigation menu/i });
  if (menu) {
    fireEvent.click(menu);
    expect(screen.getByRole("list", { name: "Features" })).toBeDefined();
  }
  const name = container.querySelector(`a[href="${path}"]`)?.textContent ?? undefined;
  unmount();
  return name;
};

const lineIds = () => openFeatureGroups().flatMap((group) => group.lines.map((line) => line.id));

it("has a row here for every switched page", () => {
  expect(SWITCHED_PAGES.map((page) => page.path)).toEqual(PAGES.map((page) => page.path));
});

describe.each(PAGES)("$name", ({ path, name, page, switches, h1, line }) => {
  const others = PAGES.filter((other) => other.path !== path);
  // Unread, read with nothing on, and read with everything on but this feature.
  it.each([null, [], ["pay", "plus", ...others.flatMap((other) => other.switches)]])(
    "is nowhere while its switch is off: %j",
    (list) => {
      vi.stubGlobal("__FLUMP_OPEN_AREAS__", list);
      expect(openPages().map((open) => open.path)).not.toContain(path);
      expect(resolveStatus(path)).toBe(404);
      expect(pageForPath(path)).toBe("NotFoundPage");
      expect(realPaths()).toEqual([
        ...STATIC_PATHS,
        ...(list?.length ? others.map((other) => other.path) : []),
      ]);
      expect(buildSitemap("https://flump.example")).not.toContain(path);
      expect(canonicalLinkTag("https://flump.example", path)).toBe("");
      expect(pageKey(path)).toBe("other");
      expect(lineIds()).not.toContain(line);
      expect(linkTo(path, <Header />)).toBeUndefined();
      expect(linkTo(path, <Footer />)).toBeUndefined();
      expect(linkTo(path, <HomeFeatures />)).toBeUndefined();
      renderAt(path, <App pages={eagerPages} />);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
        "We cannot find that page",
      );
    },
  );

  it("is everywhere once its switch is on", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", switches);
    expect(resolveStatus(`${path}/?from=home`)).toBe(200);
    expect(pageForPath(path)).toBe(page);
    expect(realPaths()).toEqual([...STATIC_PATHS, path]);
    expect(buildSitemap("https://flump.example")).toContain(
      `<loc>https://flump.example${path}</loc>`,
    );
    expect(canonicalLinkTag("https://flump.example", path)).toContain(path);
    expect(pageKey(path)).toBe(path);
    expect(lineIds()).toContain(line);
    expect(linkTo(path, <Footer />)).toBe(name);
    expect(linkTo(path, <HomeFeatures />)).toBe(name);
    const { unmount } = renderAt(path, <Header />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const menu = within(screen.getByRole("list", { name: "Features" }));
    // Marked as the page the visitor is on, after Connect AI and before the full list.
    expect(menu.getByRole("link", { current: "page" }).textContent).toBe(name);
    const names = menu.getAllByRole("link").map((link) => link.textContent);
    expect(names.slice(5, 8)).toEqual(["Connect AI", name, "All features"]);
    unmount();
    renderAt(path, <App pages={eagerPages} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(h1);
  });
});

it.each([[], ["workLog"], ["splitCosts"], ["household"]].map((list) => ({ list })))(
  "links every line on /features to a page the site has, with $list on",
  ({ list }) => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", list);
    const paths = openFeatureGroups()
      .flatMap((group) => group.lines)
      .flatMap((line) => line.more?.href.split("#")[0] ?? []);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !realPaths().includes(path))).toEqual([]);
  },
);

it("keeps the budget for two closed however Flump Plus for two is sold", () => {
  vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["budget", "plus", "plusForTwo", "splitCosts"]);
  expect(openPages().map((open) => open.path)).toEqual(["/features/group-expenses"]);
  expect(resolveStatus("/features/for-two")).toBe(404);
});
