import { createContext, useContext, useId } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import type { SectionHeaderProps } from "../SectionHeader/SectionHeader";
import { pageSection } from "./PageSection.styles";

export interface PageSectionProps extends Pick<
  SectionHeaderProps,
  | "title"
  | "description"
  | "icon"
  | "domain"
  | "tone"
  | "as"
  | "titleAddon"
  | "action"
  | "pageActions"
> {
  /** The section's content: a card, a list, a `ResultBlock`. */
  children?: ReactNode;
  /**
   * Id for the heading, when something needs to move focus to it (the heading is always
   * focusable from script). Generated when not given.
   */
  headingId?: string;
  /** Id for the section element (also data-testid). The header takes `{id}-header`. */
  id?: string;
  className?: string;
}

const BesideContext = createContext(false);

/**
 * Every `PageSection` inside sits with its header beside its content from lg, with no rule under
 * the header (Settings; owner, 23 Dec 2026). The parent spaces the sections `page.section` or more
 * apart.
 */
export const PageSectionsBeside: FC<{ children: ReactNode }> = ({ children }) => (
  <BesideContext value>{children}</BesideContext>
);

/**
 * One saved section of a page (E17 5A, STYLE-GUIDE 12.5): a `<section>` named by its
 * `SectionHeader`, holding the section's content. Use it for every block under the hero and the
 * KPI strip so sections read as separate. The modelling zone is not one of these: `ScenarioZone`
 * is its own section with its own heading and dashed outline.
 */
export const PageSection: FC<PageSectionProps> = ({
  children,
  id = "page-section",
  headingId: headingIdProp,
  className,
  ...header
}) => {
  const generatedId = useId();
  const headingId = headingIdProp ?? generatedId;
  const beside = useContext(BesideContext);
  const slots = pageSection({ beside });
  const besideLook = header.tone === "neutral" ? "plain" : "tinted";
  return (
    <section
      aria-labelledby={headingId}
      className={cx(slots.root, className)}
      data-testid={id}
      id={id}
    >
      <SectionHeader {...header} headingId={headingId} id={`${id}-header`} ruled={!beside} />
      <div className={slots.content} data-beside={beside ? besideLook : undefined}>
        {children}
      </div>
    </section>
  );
};

export default PageSection;
