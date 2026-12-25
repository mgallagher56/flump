import {
  amountText,
  CLEAR_VIEW,
  CLEAR_VIEW_LIST_KEYS,
  CLEAR_VIEW_LISTS,
  figuresOn,
  hasNothingSaved,
  isRounded,
  mainFigures,
  otherTotals,
  rowName,
  shareLine,
  UPDATE,
} from "@flump/copy/clearView";
import type { ClearViewListKey } from "@flump/copy/clearView";
import { ratesNoticeSentence } from "@flump/copy/home";
import type { ClearView, ClearViewRow } from "@flump/finance-engine/clear-view";
import { Button, Heading, HomeLogo, InlineAlert, PageBody, Text } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { ClearViewLines, ClearViewSection } from "../ClearViewSection/ClearViewSection";
import type { ClearViewLine } from "../ClearViewSection/ClearViewSection";
import { emptyLine, onScreenOnly, subheading } from "../ClearViewSection/ClearViewSection.styles";
import {
  bar,
  barActions,
  figureHint,
  figureLabel,
  figures,
  figureValue,
  lists,
  nothingSaved,
  page,
  sheet,
  titleRow,
} from "./ClearViewPage.styles";

export interface ClearViewPageProps {
  view: ClearView;
  /** The day the figures are for, as shown: "25 Dec 2026". */
  date: string;
  /** Where each list is changed, or none while its area is closed to the person. */
  updateAt: { accounts: string | null; budget: string | null };
  /** The monthly check-in, while one is due. */
  checkIn: { to: string; label: string } | null;
  settingsAt: string;
  /** The website's contact page. */
  contactAt: string;
  onSwitch: () => void;
  switching: boolean;
  switchFailed: boolean;
  onPrint: () => void;
}

const lineOf = (row: ClearViewRow): ClearViewLine => ({
  id: row.id,
  name: rowName(row),
  note: shareLine(row),
  amount: amountText(row.amount),
});

const LIST_AREA = {
  own: "accounts",
  owe: "accounts",
  moneyIn: "budget",
  moneyOut: "budget",
} as const;

/** One of the page's four lists, its total last and what net worth leaves out below it. */
const ListSection: FC<{ listKey: ClearViewListKey; view: ClearView; to: string | null }> = ({
  listKey,
  view,
  to,
}) => {
  const words = CLEAR_VIEW_LISTS[listKey];
  const content = view[listKey];
  const notCounted = "notCounted" in content ? content.notCounted : [];
  const savesToo = listKey === "moneyOut" && view.moneyOutHasSavings;
  return (
    <ClearViewSection
      action={
        to ? (
          <Button asChild className={onScreenOnly()} variant="link">
            <Link aria-label={words.update} to={to}>
              {UPDATE}
            </Link>
          </Button>
        ) : null
      }
      title={words.title}
    >
      {(headingId) => (
        <>
          {content.rows.length > 0 ? (
            <ClearViewLines
              labelledBy={headingId}
              lines={content.rows.map(lineOf)}
              total={{
                id: "total",
                name: CLEAR_VIEW.total,
                note: savesToo ? CLEAR_VIEW.savingsCount : null,
                amount: amountText(content.total),
              }}
            />
          ) : notCounted.length === 0 ? (
            <p className={emptyLine()}>{words.empty}</p>
          ) : null}
          {notCounted.length > 0 ? (
            <>
              <h3 className={subheading()} id={`${headingId}-not-counted`}>
                {CLEAR_VIEW.notCounted}
              </h3>
              <ClearViewLines
                labelledBy={`${headingId}-not-counted`}
                lines={notCounted.map(lineOf)}
              />
            </>
          ) : null}
        </>
      )}
    </ClearViewSection>
  );
};

/**
 * Clear view: a person's main figures as plain lists on one page, with no charts, pictures or
 * calculators (Marc, 25 Dec 2026). It draws its own bar, as the app's menus are not shown here.
 * Printing prints the figures alone (`data-print-root`, index.css).
 */
export const ClearViewPage: FC<ClearViewPageProps> = ({
  view,
  date,
  updateAt,
  checkIn,
  settingsAt,
  contactAt,
  onSwitch,
  switching,
  switchFailed,
  onPrint,
}) => {
  const others = otherTotals(view);
  return (
    <PageBody>
      <div className={page()} id="clear-view">
        <div className={bar()}>
          <HomeLogo current renderLink={renderHomeLogoLink} />
          <div className={barActions()}>
            <Button onClick={onPrint} size="sm" variant="secondary">
              {CLEAR_VIEW.print}
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link to={settingsAt}>{CLEAR_VIEW.settings}</Link>
            </Button>
            <Button onClick={onSwitch} pending={switching} size="sm" variant="secondary">
              {CLEAR_VIEW.toFullView}
            </Button>
          </div>
        </div>
        {switchFailed ? <InlineAlert tone="danger">{CLEAR_VIEW.switchFailed}</InlineAlert> : null}
        <div className={sheet()} data-print-root="page">
          <div className={titleRow()}>
            <div>
              <Heading as="h1">{CLEAR_VIEW.title}</Heading>
              <Text color="secondary" tabular>
                {figuresOn(date)}
              </Text>
            </div>
            {checkIn ? (
              <Button asChild className={onScreenOnly()}>
                <Link to={checkIn.to}>{checkIn.label}</Link>
              </Button>
            ) : null}
          </div>
          {/* Not the banner other pages close: the printed page must name the rates too. */}
          {view.ratesNotice ? (
            <InlineAlert tone="info">{ratesNoticeSentence(view.ratesNotice)}</InlineAlert>
          ) : null}
          {hasNothingSaved(view) ? (
            <div className={nothingSaved()}>
              <Text>{CLEAR_VIEW.nothingSaved}</Text>
              {updateAt.accounts ? (
                <Button asChild className={onScreenOnly()}>
                  <Link to={updateAt.accounts}>{CLEAR_VIEW.addAccount}</Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <dl aria-label={CLEAR_VIEW.figuresLabel} className={figures()}>
                {mainFigures(view).map((figure) => (
                  <div key={figure.key}>
                    <dt className={figureLabel()}>{figure.label}</dt>
                    <dd className={figureValue({ known: figure.isAmount })}>{figure.value}</dd>
                    <dd className={figureHint()}>{figure.hint}</dd>
                  </div>
                ))}
              </dl>
              <div className={lists()}>
                {CLEAR_VIEW_LIST_KEYS.map((key) => (
                  <ListSection key={key} listKey={key} to={updateAt[LIST_AREA[key]]} view={view} />
                ))}
                {others.length > 0 ? (
                  <ClearViewSection title={CLEAR_VIEW.othersTitle}>
                    {(headingId) => (
                      <ClearViewLines
                        labelledBy={headingId}
                        lines={others.map(({ key, label, amount, hint }) => ({
                          id: key,
                          name: label,
                          note: hint,
                          amount: amountText(amount),
                        }))}
                      />
                    )}
                  </ClearViewSection>
                ) : null}
              </div>
              {isRounded(view) ? <p className={figureHint()}>{CLEAR_VIEW.rounded}</p> : null}
            </>
          )}
        </div>
        <Button asChild className={onScreenOnly()} variant="link">
          <a href={contactAt}>{CLEAR_VIEW.contact}</a>
        </Button>
      </div>
    </PageBody>
  );
};
