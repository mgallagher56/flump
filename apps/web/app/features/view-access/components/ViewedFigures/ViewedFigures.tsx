import type { ViewAccessFiguresDto } from "@flump/api-contract";
import { CLEAR_VIEW } from "@flump/copy/clearView";
import {
  accessEnds,
  askForMore,
  figuresNote,
  viewedFigures,
  viewedIsRounded,
  viewedOn,
  viewedRatesNotice,
  viewedSections,
  viewedTaxYears,
  viewedTitle,
  VIEWED,
} from "@flump/copy/viewAccess";
import type { ViewedSection } from "@flump/copy/viewAccess";
import { Heading, InlineAlert, Text } from "@repo/ui";
import type { FC } from "react";
import { ClearViewFigures } from "~/features/clear-view/components/ClearViewFigures/ClearViewFigures";
import {
  ClearViewLines,
  ClearViewSection,
} from "~/features/clear-view/components/ClearViewSection/ClearViewSection";
import {
  emptyLine,
  subheading,
} from "~/features/clear-view/components/ClearViewSection/ClearViewSection.styles";
import { endNotes, figuresSheet, note, sectionGrid, taxYear } from "./ViewedFigures.styles";

export interface ViewedFiguresProps {
  /** The person whose figures they are, or null when they saved no name. */
  name: string | null;
  /** Their currency, which may not be the one the viewer uses. */
  currency: string;
  figures: ViewAccessFiguresDto;
  /** The UK day the figures were worked out, from the server: "2026-12-25". */
  figuresOn: string;
  /** The last day of the access, "2027-03-25". */
  endsOn: string;
  /** The page's heading, or one below it where the page is about giving access. */
  titleAs?: "h1" | "h2";
}

/** Names each year's sections apart: two years can both have "Self-employed income". */
const yearId = (taxYear: string) => `viewed-tax-year-${taxYear.replace("/", "-")}`;

/** One heading, its rows, the total from the server, and any words about them. */
const Section: FC<{ section: ViewedSection; as?: "h2" | "h3"; within?: string }> = ({
  section,
  as = "h2",
  within,
}) => {
  const Subheading = as === "h2" ? "h3" : "h4";
  return (
    <ClearViewSection as={as} title={section.title} within={within}>
      {(headingId) => (
        <>
          {section.lines.length > 0 ? (
            <ClearViewLines
              labelledBy={headingId}
              lines={section.lines}
              {...(section.total && { total: section.total })}
            />
          ) : null}
          {section.empty === null ? null : <p className={emptyLine()}>{section.empty}</p>}
          {section.apart ? (
            <>
              <Subheading className={subheading()} id={`${headingId}-apart`}>
                {section.apart.title}
              </Subheading>
              <ClearViewLines labelledBy={`${headingId}-apart`} lines={section.apart.lines} />
            </>
          ) : null}
          {section.notes.map((words) => (
            <p className={note()} key={words}>
              {words}
            </p>
          ))}
        </>
      )}
    </ClearViewSection>
  );
};

/**
 * Somebody's figures as plain rows and totals: the viewer's page, and "See what they will see"
 * before access is given, are drawn by this one component. Every amount and total comes from the
 * server. It never says that a part was not ticked.
 */
export const ViewedFigures: FC<ViewedFiguresProps> = ({
  name,
  currency,
  figures,
  figuresOn,
  endsOn,
  titleAs = "h1",
}) => {
  const whom = { name, currency };
  const main = viewedFigures(figures, whom);
  const sections = viewedSections(figures, whom);
  const rates = viewedRatesNotice(figures);
  const years = viewedTaxYears(figures, whom);
  // Only a tax year was ticked, and its records are gone.
  const nothing = main.length + sections.length + years.length === 0;
  return (
    <div className={figuresSheet()} data-testid="viewed-figures" id="viewed-figures">
      <div>
        <Heading as={titleAs} size="xl">
          {viewedTitle(name)}
        </Heading>
        <Text color="secondary" tabular>
          {viewedOn(figuresOn)}
        </Text>
        <Text color="secondary" tabular>
          {accessEnds(endsOn)}
        </Text>
      </div>
      {rates === null ? null : <InlineAlert tone="info">{rates}</InlineAlert>}
      {main.length > 0 ? <ClearViewFigures figures={main} /> : null}
      {sections.length > 0 ? (
        <div className={sectionGrid()}>
          {sections.map((section) => (
            <Section key={section.key} section={section} />
          ))}
        </div>
      ) : null}
      {years.map((year) => (
        <div className={taxYear()} key={year.taxYear}>
          <Heading as="h2" id={yearId(year.taxYear)} size="lg" tabular>
            {year.title}
          </Heading>
          <div className={sectionGrid()}>
            {year.sections.map((section) => (
              <Section as="h3" key={section.key} section={section} within={yearId(year.taxYear)} />
            ))}
          </div>
        </div>
      ))}
      {nothing ? <Text>{VIEWED.nothingYet}</Text> : null}
      <div className={endNotes()}>
        {viewedIsRounded(figures) ? <p className={note()}>{CLEAR_VIEW.rounded}</p> : null}
        {nothing ? null : <p className={note()}>{figuresNote(name)}</p>}
        <p className={note()}>{askForMore(name)}</p>
      </div>
    </div>
  );
};
