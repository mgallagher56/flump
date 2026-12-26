import type { BusinessDateDto } from "@flump/api-contract";
import {
  addBusinessStarterLabel,
  BUSINESS_DATES as COPY,
  businessStartersLeft,
} from "@flump/copy/businessMoney";
import type { BusinessDateStarter } from "@flump/copy/businessMoney";
import { groupBusinessDates } from "@flump/finance-engine/business-money";
import { CalendarCheck, CalendarDays, History, ListChecks } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleSection,
  DataList,
  EmptyState,
  Icon,
  PageSection,
} from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { ExternalLink } from "lucide-react";
import type { FC } from "react";
import { BusinessDateList } from "../BusinessDateList/BusinessDateList";
import { srOnly, starterLines, starterLink } from "./BusinessDates.styles";

export interface BusinessDatesProps {
  dates: ReadonlyArray<BusinessDateDto>;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  addDate: PageAction;
  onOpen: (date: BusinessDateDto) => void;
  onDone: (date: BusinessDateDto) => void;
  /** Starts a new date from one of the common ones. */
  onStart: (starter: BusinessDateStarter) => void;
}

/** Every deadline the business keeps, and the common ones it does not have yet. */
export const BusinessDates: FC<BusinessDatesProps> = ({
  dates,
  today,
  addDate,
  onOpen,
  onDone,
  onStart,
}) => {
  const { passed, ahead, done } = groupBusinessDates(dates, today);
  const starters = businessStartersLeft(dates);
  const list = { today, onOpen, onDone };

  const starterRow = (starter: BusinessDateStarter): DataListItem => ({
    id: starter.name,
    label: starter.name,
    secondary: (
      <span className={starterLines()}>
        {starter.about}
        {starter.link ? (
          <a
            className={starterLink()}
            href={starter.link.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {starter.link.label}
            <Icon icon={ExternalLink} size="sm" />
            <span className={srOnly()}> {COPY.opensInNewTab}</span>
          </a>
        ) : null}
      </span>
    ),
    valueDisplay: (
      <Button
        aria-label={addBusinessStarterLabel(starter.name)}
        size="sm"
        variant="outline"
        onClick={() => onStart(starter)}
      >
        {COPY.startersAdd}
      </Button>
    ),
  });

  return (
    <>
      {passed.length > 0 ? (
        <PageSection
          description={COPY.passedDescription}
          domain="budget"
          icon={CalendarCheck}
          id="business-dates-passed"
          title={COPY.passedTitle}
        >
          <BusinessDateList {...list} dates={passed} label={COPY.passedTitle} />
        </PageSection>
      ) : null}
      <PageSection
        domain="budget"
        icon={CalendarDays}
        id="business-dates-ahead"
        pageActions={[addDate]}
        title={COPY.aheadTitle}
      >
        {ahead.length > 0 ? (
          <BusinessDateList {...list} dates={ahead} label={COPY.aheadTitle} />
        ) : (
          <EmptyState
            description={COPY.noneDescription}
            headingLevel="h3"
            size="sm"
            title={COPY.noneTitle}
          />
        )}
      </PageSection>
      {starters.length > 0 ? (
        <CollapsibleSection
          defaultOpen={dates.length === 0}
          description={COPY.startersDescription}
          domain="budget"
          icon={ListChecks}
          id="business-dates-common"
          title={COPY.startersTitle}
        >
          <Card grain="standard">
            <DataList items={starters.map(starterRow)} label={COPY.startersTitle} limit={10} />
          </Card>
        </CollapsibleSection>
      ) : null}
      {done.length > 0 ? (
        <CollapsibleSection
          domain="budget"
          icon={History}
          id="business-dates-done"
          persistKey="business.dates-done"
          title={COPY.doneTitle}
        >
          <BusinessDateList {...list} dates={done} label={COPY.doneTitle} />
        </CollapsibleSection>
      ) : null}
    </>
  );
};
