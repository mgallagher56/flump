import { HELP_TOPICS } from "@flump/copy/help/article";
import type { HelpArticle } from "@flump/copy/help/article";
import { openHelpArticles } from "@flump/copy/help/articles";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { Link, useParams } from "react-router";
import { Footer } from "../../components/Footer/Footer";
import { Header } from "../../components/Header/Header";
import { HelpSearch } from "../../components/HelpSearch/HelpSearch";
import { HelpSteps } from "../../components/HelpSteps/HelpSteps";
import { HelpText } from "../../components/HelpText/HelpText";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { HELP_LINK, helpArticlePath, helpTopicPath } from "../../utils/helpLink";
import { isAreaOpen } from "../../utils/openAreas";
import { NotFoundPage } from "../NotFoundPage/NotFoundPage";
import {
  answer,
  article as articleColumn,
  articleLink,
  columns,
  contactCard,
  crumbLink,
  crumbs,
  heading,
  mainContent,
  nextCard,
  nextGrid,
  nextLink,
  onThisPage,
  pageLink,
  question,
  questionAnswer,
  questionItem,
  questionList,
  section,
  sectionHeading,
  sideHeading,
  sideList,
  sideTopics,
  stuckLink,
  title,
} from "./HelpArticlePage.styles";

const SideTopics: FC<{ current: HelpArticle; articles: ReadonlyArray<HelpArticle> }> = ({
  current,
  articles,
}) => {
  const topics = HELP_TOPICS.filter((topic) =>
    articles.some((article) => article.topic === topic.key),
  );
  return (
    <nav aria-label="Help topics" className={sideTopics}>
      {topics.map((topic) =>
        topic.key === current.topic ? (
          <div key={topic.key}>
            <p className={sideHeading}>{topic.title}</p>
            <ul className={sideList}>
              {articles
                .filter((article) => article.topic === topic.key)
                .map((article) => (
                  <li key={article.id}>
                    <Link
                      aria-current={article.id === current.id ? "page" : undefined}
                      className={articleLink}
                      to={helpArticlePath(article.id)}
                    >
                      {article.title}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ) : (
          <Link className={articleLink} key={topic.key} to={helpTopicPath(topic.key)}>
            {topic.title}
          </Link>
        ),
      )}
    </nav>
  );
};

const ArticleView: FC<{ article: HelpArticle; articles: ReadonlyArray<HelpArticle> }> = ({
  article,
  articles,
}) => {
  const topic = HELP_TOPICS.find(({ key }) => key === article.topic);
  const questions = article.questions ?? [];
  const next = articles.filter(({ id }) => article.related.includes(id));
  const parts = [
    { id: "steps", name: "Steps" },
    ...(questions.length > 0 ? [{ id: "questions", name: "Common questions" }] : []),
    ...(next.length > 0 ? [{ id: "next", name: "Next" }] : []),
  ];
  return (
    <div className={columns}>
      <div>
        <HelpSearch articles={articles} placeholder="Search help">
          <SideTopics articles={articles} current={article} />
        </HelpSearch>
      </div>

      <article aria-labelledby="article-title" className={articleColumn}>
        <nav aria-label="Breadcrumb">
          <ol className={crumbs}>
            <li>
              <Link className={crumbLink} to={HELP_LINK.path}>
                {HELP_LINK.name}
              </Link>
            </li>
            {topic && (
              <li>
                <Link className={crumbLink} to={helpTopicPath(topic.key)}>
                  {topic.title}
                </Link>
              </li>
            )}
          </ol>
        </nav>
        <header className={heading}>
          <h1 className={title} id="article-title">
            {article.title}
          </h1>
          <p className={answer}>{article.answer}</p>
        </header>

        <section aria-label="Steps" className={section} id="steps">
          <HelpSteps article={article} />
        </section>

        {questions.length > 0 && (
          <section aria-labelledby="questions-title" className={section} id="questions">
            <h2 className={sectionHeading} id="questions-title">
              Common questions
            </h2>
            <div className={questionList}>
              {questions.map((item) => (
                <div className={questionItem} key={item.question}>
                  <h3 className={question}>{item.question}</h3>
                  <p className={questionAnswer}>
                    <HelpText text={item.answer} />
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <SoftCard band="canvas" className={contactCard} radius="panel">
          <p className={question}>Still stuck?</p>
          <Link className={stuckLink} to="/contact">
            Contact us
          </Link>
        </SoftCard>

        {next.length > 0 && (
          <section aria-labelledby="next-title" className={section} id="next">
            <h2 className={sectionHeading} id="next-title">
              Next
            </h2>
            <ul className={nextGrid}>
              {next.map((related) => (
                <SoftCard
                  as="li"
                  band="canvas"
                  className={nextCard}
                  key={related.id}
                  radius="panel"
                >
                  <Link className={nextLink} to={helpArticlePath(related.id)}>
                    {related.title}
                    <ArrowRight aria-hidden="true" size={18} />
                  </Link>
                </SoftCard>
              ))}
            </ul>
          </section>
        )}
      </article>

      <nav aria-labelledby="on-this-page" className={onThisPage}>
        <p className={sideHeading} id="on-this-page">
          On this page
        </p>
        <ul className={sideList}>
          {parts.map((part) => (
            <li key={part.id}>
              <a className={pageLink} href={`#${part.id}`}>
                {part.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
};

export const HelpArticlePage: FC = () => {
  const { article: id } = useParams();
  const articles = openHelpArticles(isAreaOpen);
  const article = articles.find((one) => one.id === id?.toLowerCase());
  if (!article) {
    return <NotFoundPage />;
  }
  return (
    <MarketingPageShell>
      <PageMeta description={article.answer} title={`${article.title} | Flump help`} />
      <Header />
      <main className={mainContent} id="main" tabIndex={-1}>
        <ArticleView article={article} articles={articles} key={article.id} />
      </main>
      <Footer />
    </MarketingPageShell>
  );
};
