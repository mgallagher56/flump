import { AccessibilityPage } from "./pages/AccessibilityPage/AccessibilityPage";
import { AiConnectionPage } from "./pages/AiConnectionPage/AiConnectionPage";
import { AreaPage } from "./pages/AreaPage/AreaPage";
import { ContactPage } from "./pages/ContactPage/ContactPage";
import { CookiesPage } from "./pages/CookiesPage/CookiesPage";
import { FeaturesIndexPage } from "./pages/FeaturesIndexPage/FeaturesIndexPage";
import { FiguresPage } from "./pages/FiguresPage/FiguresPage";
import { ForTwoPage } from "./pages/ForTwoPage/ForTwoPage";
import { GroupExpensesPage } from "./pages/GroupExpensesPage/GroupExpensesPage";
import { HelpArticlePage } from "./pages/HelpArticlePage/HelpArticlePage";
import { HelpPage } from "./pages/HelpPage/HelpPage";
import { HomePage } from "./pages/HomePage/HomePage";
import { MobileAppPage } from "./pages/MobileAppPage/MobileAppPage";
import { NotFoundPage } from "./pages/NotFoundPage/NotFoundPage";
import { PricingPage } from "./pages/PricingPage/PricingPage";
import { PrivacyPage } from "./pages/PrivacyPage/PrivacyPage";
import { SecurityPage } from "./pages/SecurityPage/SecurityPage";
import { SelfEmployedPage } from "./pages/SelfEmployedPage/SelfEmployedPage";
import { TermsPage } from "./pages/TermsPage/TermsPage";
import type { PageSet } from "./pageSet";

/** Every page, imported up front: the server render and the tests. The browser uses `lazyPages`. */
export const eagerPages: PageSet = {
  HomePage,
  FeaturesIndexPage,
  AreaPage,
  AiConnectionPage,
  PricingPage,
  SecurityPage,
  FiguresPage,
  GroupExpensesPage,
  SelfEmployedPage,
  ForTwoPage,
  HelpPage,
  HelpArticlePage,
  MobileAppPage,
  ContactPage,
  PrivacyPage,
  TermsPage,
  CookiesPage,
  AccessibilityPage,
  NotFoundPage,
};
