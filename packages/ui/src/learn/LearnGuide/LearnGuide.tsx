import { MONEY_HELP_TITLE } from "@flump/copy/moneyHelpTitle";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { FC, ReactNode } from "react";
import { DebtHelpLink } from "../../patterns/DebtHelpLink/DebtHelpLink";
import { MoneyHelperGuidance } from "../../patterns/MoneyHelperGuidance/MoneyHelperGuidance";
import { Heading } from "../../primitives/Heading/Heading";
import { Icon } from "../../primitives/Icon/Icon";
import { getToolEntry } from "../../tools/toolCatalog";
import { LEARN_CALCULATORS_HEADING, LEARN_LINKS_HEADING, learnGuideNotice } from "../learnGuides";
import type { LearnGuideEntry } from "../learnGuides";
import {
  learnLink,
  learnLinkList,
  learnNotice,
  learnParagraph,
  learnPoints,
  learnRelated,
  learnRoot,
  learnSection,
  learnSrOnly,
} from "./LearnGuide.styles";

/** Renders an in-app link with the app's router; defaults to a plain anchor. */
export type LearnGuideRenderLink = (
  href: string,
  className: string,
  children: ReactNode,
) => ReactNode;

export interface LearnGuideProps {
  guide: LearnGuideEntry;
  renderLink?: LearnGuideRenderLink;
  /** False while the calculators area is not open to this person (rollout flags): no links to it. */
  showCalculators?: boolean;
}

const defaultRenderLink: LearnGuideRenderLink = (href, className, children) => (
  <a className={className} href={href}>
    {children}
  </a>
);

/**
 * One money guide's body, under the page's h1: each section an h2 with its paragraphs and list,
 * then the calculators for the topic, outside pages, the topic's one fixed MoneyHelper line,
 * the link to the help page (the same on every guide) and the guidance notice with the month the guide was checked. All of it is in the server-rendered
 * HTML, open, with no script. The same words for every reader (advice boundary R4).
 */
export const LearnGuide: FC<LearnGuideProps> = ({
  guide,
  renderLink = defaultRenderLink,
  showCalculators = true,
}) => {
  const links = guide.links ?? [];
  return (
    <article className={learnRoot()} data-learn-guide={guide.slug}>
      {guide.sections.map((section) => (
        <section
          aria-labelledby={`${section.id}-title`}
          className={learnSection()}
          id={section.id}
          key={section.id}
        >
          <Heading as="h2" id={`${section.id}-title`} size="md">
            {section.heading}
          </Heading>
          {section.body.map((paragraph) => (
            <p className={learnParagraph()} key={paragraph}>
              {paragraph}
            </p>
          ))}
          {section.points && (
            <ul className={learnPoints()}>
              {section.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {showCalculators && guide.tools.length > 0 && (
        <section aria-labelledby="learn-calculators-title" className={learnRelated()}>
          <Heading as="h2" id="learn-calculators-title" size="sm">
            {LEARN_CALCULATORS_HEADING}
          </Heading>
          <ul className={learnLinkList()}>
            {guide.tools.map((slug) => (
              <li key={slug}>
                {renderLink(
                  `/tools/${slug}`,
                  learnLink(),
                  <>
                    {getToolEntry(slug).title}
                    <Icon icon={ArrowRight} size="sm" />
                  </>,
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {links.length > 0 && (
        <section aria-labelledby="learn-links-title" className={learnRelated()}>
          <Heading as="h2" id="learn-links-title" size="sm">
            {LEARN_LINKS_HEADING}
          </Heading>
          <ul className={learnLinkList()}>
            {links.map((link) => (
              <li key={link.href}>
                <a
                  className={learnLink()}
                  href={link.href}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {link.label}
                  <Icon icon={ExternalLink} size="sm" />
                  <span className={learnSrOnly()}> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {guide.help === "debt" && <DebtHelpLink />}
      {guide.help === "pension" && <MoneyHelperGuidance />}

      <p className={learnNotice()}>{renderLink("/learn/help", learnLink(), MONEY_HELP_TITLE)}</p>

      <p className={learnNotice()}>{learnGuideNotice(guide.checked)}</p>
    </article>
  );
};

export default LearnGuide;
