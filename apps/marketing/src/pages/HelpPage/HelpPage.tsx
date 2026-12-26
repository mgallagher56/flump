import { HELP_TOPICS } from "@flump/copy/help/article";
import type { HelpTopicKey } from "@flump/copy/help/article";
import { openHelpArticles } from "@flump/copy/help/articles";
import type { IconComponent } from "@flump/icons/web";
import { Button, IconTile } from "@repo/ui";
import type { IconTileTone } from "@repo/ui";
import {
  Banknote,
  Bot,
  ClipboardList,
  CreditCard,
  PiggyBank,
  Rocket,
  Scale,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import type { FC } from "react";
import { Link } from "react-router";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import type { OrbTone } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { HelpSearch } from "../../components/HelpSearch/HelpSearch";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { helpArticlePath } from "../../utils/helpLink";
import { isAreaOpen } from "../../utils/openAreas";
import { getAppUrl } from "../../utils/url";
import {
  articleLink,
  articleList,
  cardHeading,
  cardLine,
  hero,
  heroInner,
  heroOrb,
  heroTitle,
  mainContent,
  moreCard,
  moreGrid,
  popular,
  topicCard,
  topicGrid,
  topicWords,
} from "./HelpPage.styles";

const TOPIC_LOOK: Readonly<Record<HelpTopicKey, { icon: IconComponent; tone: IconTileTone }>> = {
  start: { icon: Rocket, tone: "teal" },
  accounts: { icon: Scale, tone: "accent" },
  budget: { icon: Wallet, tone: "rose" },
  income: { icon: Banknote, tone: "violet" },
  work: { icon: ClipboardList, tone: "violet" },
  savings: { icon: PiggyBank, tone: "sage" },
  debt: { icon: CreditCard, tone: "apricot" },
  ai: { icon: Bot, tone: "accent" },
  you: { icon: ShieldCheck, tone: "teal" },
};

const POPULAR = [
  "do-your-monthly-check-in",
  "add-a-bill",
  "download-your-data",
  "close-an-account",
];

const ORBS: ReadonlyArray<{ tone: OrbTone; place: "left" | "leftSmall" | "right" | "rightSmall" }> =
  [
    { tone: "teal", place: "left" },
    { tone: "sky", place: "leftSmall" },
    { tone: "violet", place: "right" },
    { tone: "rose", place: "rightSmall" },
  ];

export const HelpPage: FC = () => {
  const articles = openHelpArticles(isAreaOpen);
  const popularArticles = POPULAR.flatMap((id) => articles.find((one) => one.id === id) ?? []);
  const topics = HELP_TOPICS.map((topic) => ({
    ...topic,
    articles: articles.filter((article) => article.topic === topic.key),
  })).filter((topic) => topic.articles.length > 0);
  return (
    <MarketingPageShell>
      <PageMeta
        description="Step by step help for Flump: setting up, accounts, budget, income, Self Assessment and your account."
        title="Help | Flump"
      />

      <Header />

      <main className={mainContent} id="main" tabIndex={-1}>
        <section aria-labelledby="help-title" className={hero}>
          {ORBS.map(({ tone, place }) => (
            <span className={heroOrb({ place })} key={place}>
              <GlassOrb tone={tone} />
            </span>
          ))}
          <div className={heroInner}>
            <h1 className={heroTitle} id="help-title">
              How can we help?
            </h1>
            <HelpSearch
              articles={articles}
              placeholder="Search help, such as “add a bill”"
              size="lg"
            >
              <ul aria-label="Suggested articles" className={popular}>
                {popularArticles.map((article) => (
                  <li key={article.id}>
                    <Button asChild size="sm" variant="outline">
                      <Link to={helpArticlePath(article.id)}>{article.title}</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </HelpSearch>
          </div>
        </section>

        <MarketingBand id="topics" title="Topics" tone="card">
          <ul aria-label="Topics" className={topicGrid}>
            {topics.map((topic) => (
              <SoftCard as="li" className={topicCard} id={topic.key} key={topic.key} radius="panel">
                <IconTile colouredIcon {...TOPIC_LOOK[topic.key]} />
                <div className={topicWords}>
                  <h3 className={cardHeading}>{topic.title}</h3>
                  <p className={cardLine}>{topic.line}</p>
                  <ul aria-label={topic.title} className={articleList}>
                    {topic.articles.map((article) => (
                      <li key={article.id}>
                        <Link className={articleLink} to={helpArticlePath(article.id)}>
                          {article.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </SoftCard>
            ))}
          </ul>
          <div className={moreGrid}>
            <SoftCard
              as="section"
              aria-labelledby="learn-title"
              className={moreCard}
              radius="panel"
            >
              <h2 className={cardHeading} id="learn-title">
                Learn about money
              </h2>
              <p className={cardLine}>Guides on payslips, debt, pensions and more.</p>
              <Button asChild variant="outline">
                <a href={`${getAppUrl()}/learn`}>Money guides</a>
              </Button>
            </SoftCard>
            <SoftCard
              as="section"
              aria-labelledby="stuck-title"
              className={moreCard}
              radius="panel"
            >
              <h2 className={cardHeading} id="stuck-title">
                Still stuck?
              </h2>
              <p className={cardLine}>Email us and say what you were trying to do.</p>
              <Button asChild variant="primary">
                <Link to="/contact">Contact us</Link>
              </Button>
            </SoftCard>
          </div>
        </MarketingBand>
      </main>

      <Footer />
    </MarketingPageShell>
  );
};
