import type { PageName, PageSet } from "./pageSet";
import { hasTryIt } from "./utils/featureLinks";
import type { MoneyAreaKey } from "./utils/featureLinks";
import { ChunkPage, pageChunk } from "./utils/pageChunk";

const chunks = {
  HomePage: pageChunk(
    () => import("./pages/HomePage/HomePage").then((m) => m.HomePage),
    () => ["more-detail"],
  ),
  FeaturesIndexPage: pageChunk(() =>
    import("./pages/FeaturesIndexPage/FeaturesIndexPage").then((m) => m.FeaturesIndexPage),
  ),
  AreaPage: pageChunk<{ area: MoneyAreaKey }>(
    () => import("./pages/AreaPage/AreaPage").then((m) => m.AreaPage),
    ({ area }) => (hasTryIt(area) ? ["charts", "try-it"] : ["charts"]),
  ),
  AiConnectionPage: pageChunk(
    () => import("./pages/AiConnectionPage/AiConnectionPage").then((m) => m.AiConnectionPage),
    () => ["charts"],
  ),
  PricingPage: pageChunk(() =>
    import("./pages/PricingPage/PricingPage").then((m) => m.PricingPage),
  ),
  SecurityPage: pageChunk(() =>
    import("./pages/SecurityPage/SecurityPage").then((m) => m.SecurityPage),
  ),
  FiguresPage: pageChunk(() =>
    import("./pages/FiguresPage/FiguresPage").then((m) => m.FiguresPage),
  ),
  GroupExpensesPage: pageChunk(() =>
    import("./pages/GroupExpensesPage/GroupExpensesPage").then((m) => m.GroupExpensesPage),
  ),
  SelfEmployedPage: pageChunk(() =>
    import("./pages/SelfEmployedPage/SelfEmployedPage").then((m) => m.SelfEmployedPage),
  ),
  ForTwoPage: pageChunk(() => import("./pages/ForTwoPage/ForTwoPage").then((m) => m.ForTwoPage)),
  HelpPage: pageChunk(() => import("./pages/HelpPage/HelpPage").then((m) => m.HelpPage)),
  HelpArticlePage: pageChunk(() =>
    import("./pages/HelpArticlePage/HelpArticlePage").then((m) => m.HelpArticlePage),
  ),
  MobileAppPage: pageChunk(() =>
    import("./pages/MobileAppPage/MobileAppPage").then((m) => m.MobileAppPage),
  ),
  ContactPage: pageChunk(() =>
    import("./pages/ContactPage/ContactPage").then((m) => m.ContactPage),
  ),
  PrivacyPage: pageChunk(() =>
    import("./pages/PrivacyPage/PrivacyPage").then((m) => m.PrivacyPage),
  ),
  TermsPage: pageChunk(() => import("./pages/TermsPage/TermsPage").then((m) => m.TermsPage)),
  CookiesPage: pageChunk(() =>
    import("./pages/CookiesPage/CookiesPage").then((m) => m.CookiesPage),
  ),
  AccessibilityPage: pageChunk(() =>
    import("./pages/AccessibilityPage/AccessibilityPage").then((m) => m.AccessibilityPage),
  ),
  NotFoundPage: pageChunk(() =>
    import("./pages/NotFoundPage/NotFoundPage").then((m) => m.NotFoundPage),
  ),
};

/** Every page as its own chunk, for the browser. */
export const lazyPages: PageSet = {
  HomePage: () => <ChunkPage chunk={chunks.HomePage} props={{}} />,
  FeaturesIndexPage: () => <ChunkPage chunk={chunks.FeaturesIndexPage} props={{}} />,
  AreaPage: (props) => <ChunkPage chunk={chunks.AreaPage} props={props} />,
  AiConnectionPage: () => <ChunkPage chunk={chunks.AiConnectionPage} props={{}} />,
  PricingPage: () => <ChunkPage chunk={chunks.PricingPage} props={{}} />,
  SecurityPage: () => <ChunkPage chunk={chunks.SecurityPage} props={{}} />,
  FiguresPage: () => <ChunkPage chunk={chunks.FiguresPage} props={{}} />,
  GroupExpensesPage: () => <ChunkPage chunk={chunks.GroupExpensesPage} props={{}} />,
  SelfEmployedPage: () => <ChunkPage chunk={chunks.SelfEmployedPage} props={{}} />,
  ForTwoPage: () => <ChunkPage chunk={chunks.ForTwoPage} props={{}} />,
  HelpPage: () => <ChunkPage chunk={chunks.HelpPage} props={{}} />,
  HelpArticlePage: () => <ChunkPage chunk={chunks.HelpArticlePage} props={{}} />,
  MobileAppPage: () => <ChunkPage chunk={chunks.MobileAppPage} props={{}} />,
  ContactPage: () => <ChunkPage chunk={chunks.ContactPage} props={{}} />,
  PrivacyPage: () => <ChunkPage chunk={chunks.PrivacyPage} props={{}} />,
  TermsPage: () => <ChunkPage chunk={chunks.TermsPage} props={{}} />,
  CookiesPage: () => <ChunkPage chunk={chunks.CookiesPage} props={{}} />,
  AccessibilityPage: () => <ChunkPage chunk={chunks.AccessibilityPage} props={{}} />,
  NotFoundPage: () => <ChunkPage chunk={chunks.NotFoundPage} props={{}} />,
};

/** Loads one page's chunk, so the first render after it can hydrate without suspending. */
export const preloadPage = (name: PageName): Promise<unknown> =>
  (chunks satisfies Record<PageName, { preload: () => Promise<unknown> }>)[name].preload();
