import {
  BUSINESS_DETAILS,
  LEGAL_PAGE_LINKS,
  LEGAL_REVIEW_NOTE,
  legalPageLink,
} from "@flump/business-details";
import type { LegalPageKey } from "@flump/business-details";
import { LEGAL_VERSIONS } from "@flump/business-details/legal-versions";
import { legalRuns } from "@flump/copy/legalDocument";
import type { LegalBlock, LegalDocument } from "@flump/copy/legalDocument";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { mailto, SUPPORT_EMAIL } from "../../utils/site";
import { Footer } from "../Footer/Footer";
import { GlassOrb } from "../GlassOrb/GlassOrb";
import type { OrbTone } from "../GlassOrb/GlassOrb";
import { Header } from "../Header/Header";
import { PageMeta } from "../PageMeta/PageMeta";
import {
  container,
  headerBlock,
  headerOrbs,
  heading,
  intro as introStyle,
  link,
  mainContent,
  note,
  otherPages,
  otherPagesList,
  pageShell,
  section,
  sectionHeading,
  versionHistory,
  versionLine,
} from "./LegalPage.styles";

/** True while the name, address or mailbox printed on the legal pages is a stand-in. */
export const hasPlaceholderDetails = (): boolean =>
  BUSINESS_DETAILS.legalName.isPlaceholder ||
  BUSINESS_DETAILS.registeredOffice.isPlaceholder ||
  BUSINESS_DETAILS.supportEmail.isPlaceholder;

export const PLACEHOLDER_DETAILS_NOTE =
  "The name, address and email address on this page are placeholders until Flump's details are confirmed. The email address is not monitored yet.";

/**
 * The header band's three orb colours, biggest first. Privacy and terms are the approved
 * prototypes'; cookies and accessibility have no prototype of their own (a listed deviation).
 */
export const LEGAL_ORB_TONES: Record<LegalPageKey, readonly [OrbTone, OrbTone, OrbTone]> = {
  privacy: ["teal", "violet", "sky"],
  terms: ["violet", "sky", "teal"],
  cookies: ["sky", "teal", "violet"],
  accessibility: ["teal", "sky", "violet"],
};

const ORB_SLOTS = [0, 1, 2] as const;

/**
 * Still glass orbs in the header band only (the approved privacy and terms prototypes, MP8): in
 * the margins beside the reading column on wide screens, two small ones above the title on phones,
 * never beside or behind the text below. CSS only: no script, so neither motion library can load.
 */
const HeaderOrbs: FC<{ page: LegalPageKey }> = ({ page }) => (
  <span aria-hidden="true" className={headerOrbs} data-legal-orbs="">
    {ORB_SLOTS.map((slot) => (
      <span data-legal-orb={slot} key={slot}>
        <GlassOrb tone={LEGAL_ORB_TONES[page][slot]} />
      </span>
    ))}
  </span>
);

export interface LegalPageProps {
  page: LegalPageKey;
  /** Meta description, one sentence. */
  description: string;
  /** The short paragraph under the title. */
  intro: ReactNode;
  children: ReactNode;
}

/**
 * The shell of every legal page (E19): title, a dated version line, who checked the page, the
 * placeholder notice while business details are stand-ins, the sections, and links to the other
 * legal pages. Names, paths and versions come from `@flump/business-details`.
 */
export const LegalPage: FC<LegalPageProps> = ({ page, description, intro, children }) => {
  const { title } = legalPageLink(page);
  const { version, updated } = LEGAL_VERSIONS[page];
  return (
    <div className={pageShell()}>
      <PageMeta description={description} title={`${title} | Flump`} />

      <Header />

      <main className={mainContent()} id="main" tabIndex={-1}>
        <div className={container()}>
          <div className={headerBlock()}>
            <HeaderOrbs page={page} />
            <h1 className={heading()}>{title}</h1>
            <p className={introStyle()}>{intro}</p>
            <p className={versionLine()} data-testid="legal-version">
              Version {version}, {updated}
            </p>
            <p className={note()} data-testid="legal-review-note">
              {LEGAL_REVIEW_NOTE}
            </p>
            {hasPlaceholderDetails() && (
              <p className={note()} data-placeholder data-testid="legal-placeholder-note">
                {PLACEHOLDER_DETAILS_NOTE}
              </p>
            )}
          </div>

          {children}

          <nav aria-labelledby="legal-other-pages" className={otherPages()}>
            <h2 className={sectionHeading()} id="legal-other-pages">
              Related pages
            </h2>
            <ul className={otherPagesList()}>
              {LEGAL_PAGE_LINKS.filter((other) => other.key !== page).map((other) => (
                <li key={other.key}>
                  <Link className={link()} to={other.path}>
                    {other.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link className={link()} to="/security">
                  Security and privacy
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export interface LegalSectionProps {
  /** Anchor id, also used for the heading's id (`<id>-heading`). */
  id: string;
  title: string;
  children: ReactNode;
}

/** One titled section of a legal page, with an anchor so other pages can link to it. */
export const LegalSection: FC<LegalSectionProps> = ({ id, title, children }) => (
  <section aria-labelledby={`${id}-heading`} className={section()} id={id}>
    <h2 className={sectionHeading()} id={`${id}-heading`}>
      {title}
    </h2>
    {children}
  </section>
);

/** A link to another page of the marketing site, styled for running text. */
export const LegalLink: FC<{ to: string; children: ReactNode }> = ({ to, children }) => (
  <Link className={link()} to={to}>
    {children}
  </Link>
);

/** A link that leaves the site (a regulator or a provider). Opens in the same tab. */
export const ExternalLink: FC<{ href: string; children: ReactNode }> = ({ href, children }) => (
  <a className={link()} href={href} rel="noreferrer">
    {children}
  </a>
);

/** The contact mailbox as a link. Mail subjects never carry financial data. */
export const ContactEmail: FC<{ subject: string }> = ({ subject }) => (
  <a className={link()} href={mailto(SUPPORT_EMAIL, subject)}>
    {SUPPORT_EMAIL}
  </a>
);

/** One marked line (`@flump/copy/legalDocument`) as text, bold words and links. */
const LegalLine: FC<{ line: string }> = ({ line }) =>
  // A line's stretches never move, so their place in it is a stable key.
  legalRuns(line).map(({ text, strong, link: to }, i) => {
    if (to?.startsWith("/")) {
      return (
        <LegalLink key={i} to={to}>
          {text}
        </LegalLink>
      );
    }
    if (to) {
      return (
        <a
          className={link()}
          href={to}
          key={i}
          rel={to.startsWith("mailto:") ? undefined : "noreferrer"}
        >
          {text}
        </a>
      );
    }
    return strong ? <strong key={i}>{text}</strong> : text;
  });

const LegalBlockView: FC<{ block: LegalBlock }> = ({ block: { kind, lines } }) => {
  if (kind === "list" || kind === "history") {
    return (
      <ul className={kind === "history" ? versionHistory() : undefined}>
        {lines.map((line) => (
          <li key={line}>
            <LegalLine line={line} />
          </li>
        ))}
      </ul>
    );
  }
  const Tag = kind === "heading" ? "h3" : "p";
  return lines.map((line) => (
    <Tag key={line}>
      <LegalLine line={line} />
    </Tag>
  ));
};

/** The sections of a document whose words are shared with the phone app. */
export const LegalDocumentSections: FC<{ document: LegalDocument }> = ({ document }) =>
  document.sections.map(({ id, title, blocks }) => (
    <LegalSection id={id} key={id} title={title}>
      {blocks.map((block) => (
        <LegalBlockView block={block} key={block.lines[0]} />
      ))}
    </LegalSection>
  ));
