import { Suspense } from "react";
import { Route, Routes } from "react-router";
import { ThemeProvider } from "./context/ThemeContext";
import { FIXED_PAGES } from "./pageSet";
import type { PageSet } from "./pageSet";
import { MONEY_AREA_LINKS } from "./utils/featureLinks";
import { HELP_LINK, helpArticlePath } from "./utils/helpLink";
import { isHelpOpen } from "./utils/openAreas";
import { openPages } from "./utils/switchedPages";

/**
 * The routes. `pages` is the eager set on the server and in tests, and the lazy set in the browser,
 * where each page is its own chunk (`lazyPages.tsx`); `pageForPath` in `pageSet.ts` mirrors these
 * routes so the current page's chunk loads before hydration.
 */
export default function App({ pages }: { pages: PageSet }) {
  const { AreaPage, HelpPage, HelpArticlePage, NotFoundPage } = pages;
  return (
    <ThemeProvider>
      {/* A page reached by a link suspends while its chunk loads; the router's transition keeps
          the old page on screen, so the fallback is never seen in practice. */}
      <Suspense fallback={null}>
        <Routes>
          {/* /mcp answers 301 to the AI connection page, and /tools and the former calculator pages
            to the web app's calculators (server/redirects.ts). */}
          {Object.entries(FIXED_PAGES).map(([path, page]) => {
            const Page = pages[page];
            return <Route element={<Page />} key={path} path={path} />;
          })}
          {Object.values(MONEY_AREA_LINKS).map((area) => (
            <Route
              key={area.key}
              path={area.path}
              element={<AreaPage area={area.key} key={area.key} />}
            />
          ))}
          {/* Pages waiting for a rollout switch: no route, so the not-found page, until it is on. */}
          {openPages().map(({ page, path }) => {
            const Page = pages[page];
            return <Route element={<Page />} key={path} path={path} />;
          })}
          {isHelpOpen() && <Route element={<HelpPage />} path={HELP_LINK.path} />}
          {isHelpOpen() && (
            <Route element={<HelpArticlePage />} path={helpArticlePath(":article")} />
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ThemeProvider>
  );
}
