import { DATES } from "@flump/copy/budget";
import { categoryLabel } from "@flump/copy/budgetShared";
import { PLAN_LINE_WORDS, PLAN_RESULT, shortMonthsWords } from "@flump/copy/planAChange";
import {
  NEXT_YEAR_PROBLEM,
  nextYearLineNote,
  PLAN_NEXT_YEAR as COPY,
} from "@flump/copy/planNextYear";
import {
  MAX_PLAN_PERCENT,
  nextYearProblems,
  nextYearRise,
  risenAmounts,
  takesRise,
} from "@flump/finance-engine/plans";
import type {
  NextYearChange,
  NextYearDraft,
  NextYearLine,
  NextYearRise,
  NextYearTotals,
  PlanSides,
} from "@flump/finance-engine/plans";
import {
  Checkbox,
  controlProps,
  CurrencyInput,
  FormField,
  Heading,
  InlineAlert,
  Money,
  PercentInput,
  SegmentedControl,
  Select,
  StatusBadge,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@repo/ui";
import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { nextYearFieldId, planMonthsBetween } from "../../planDrafts";
import {
  yearAnswer,
  yearLegend,
  yearList,
  yearNote,
  yearPart,
  yearSide,
  yearTable,
} from "./PlanNextYear.styles";

const SAME_OR_CHANGES = [
  { value: "same", label: COPY.same },
  { value: "changes", label: COPY.changes },
] as const;

const FIGURES = [
  ["income", COPY.moneyIn],
  ["goingOut", COPY.goingOut],
  ["saved", COPY.saved],
  ["leftOver", COPY.leftOver],
] as const;

const NOT_ANSWERED: NextYearChange = { amount: null, from: null };

const Part: FC<{ title: string; id: string; children: ReactNode }> = ({ title, id, children }) => (
  <section aria-labelledby={`plan-next-${id}-heading`} className={yearPart()}>
    <Heading as="h4" id={`plan-next-${id}-heading`} size="xs">
      {title}
    </Heading>
    {children}
  </section>
);

const Totals: FC<{ year: NextYearDraft["year"]; totals: PlanSides<NextYearTotals> | null }> = ({
  year,
  totals,
}) =>
  totals === null ? (
    <p className={yearNote()}>{COPY.noTotals}</p>
  ) : (
    <Table appearance="soft" caption={COPY.totals(year)} className={yearTable()}>
      <THead>
        <Tr>
          <Th>{COPY.figure}</Th>
          <Th numeric>
            <span className={yearSide()}>
              <StatusBadge>{PLAN_RESULT.estimate}</StatusBadge> {PLAN_RESULT.yours}
            </span>
          </Th>
          <Th numeric>
            <span className={yearSide()}>
              <StatusBadge>{PLAN_RESULT.illustration}</StatusBadge> {PLAN_RESULT.withPlan}
            </span>
          </Th>
        </Tr>
      </THead>
      <TBody>
        {FIGURES.map(([key, label]) => (
          <Tr key={key}>
            <Th scope="row">{label}</Th>
            <Td numeric>
              <Money value={totals.yours[key]} />
            </Td>
            <Td numeric>
              <Money value={totals.withPlan[key]} />
            </Td>
          </Tr>
        ))}
        <Tr>
          <Th scope="row">{COPY.shortMonths}</Th>
          <Td numeric>{shortMonthsWords(totals.yours.shortMonths)}</Td>
          <Td numeric>{shortMonthsWords(totals.withPlan.shortMonths)}</Td>
        </Tr>
      </TBody>
    </Table>
  );

const nameOf = PLAN_LINE_WORDS.lineName;

const monthField = (
  id: string,
  error: string | undefined,
  value: string | null,
  { from, to }: { from: string; to: string },
  onChange: (month: string | null) => void,
) => (
  <FormField required error={error} id={id} label={COPY.from}>
    {(field) => (
      <Select
        {...controlProps(field)}
        options={planMonthsBetween(from, to)}
        placeholder={DATES.chooseMonth}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
      />
    )}
  </FormField>
);

const laterNotes = ({ changes, frequency }: NextYearLine) =>
  changes.map(({ month, amount }) => (
    <p className={yearNote()} key={month}>
      {COPY.later(amount, frequency, month)}
    </p>
  ));

export interface PlanNextYearProps {
  draft: NextYearDraft;
  totals: PlanSides<NextYearTotals> | null;
  hasChanges: boolean;
  sent: boolean;
  onDraft: (draft: NextYearDraft) => void;
}

export const PlanNextYear: FC<PlanNextYearProps> = ({
  draft,
  totals,
  hasChanges,
  sent,
  onDraft,
}) => {
  const { rows, year, changed } = draft;
  const typed = useRef("");
  const isUnread = (value: number | null) => value === null && typed.current.trim() !== "";
  const problems = sent ? nextYearProblems(draft) : [];
  const errorOf = (key: string, field: keyof typeof NEXT_YEAR_PROBLEM) =>
    problems.some((problem) => problem.key === key && problem.field === field)
      ? NEXT_YEAR_PROBLEM[field]
      : undefined;
  const change = (key: string, next: NextYearChange | null) => {
    const { [key]: _was, ...others } = changed;
    onDraft({ ...draft, changed: next ? { ...others, [key]: next } : others });
  };
  const raise = (category: string, over: Partial<NextYearRise>) =>
    onDraft({
      ...draft,
      rises: { ...draft.rises, [category]: { ...nextYearRise(draft, category), ...over } },
    });

  const asked = (line: NextYearLine) => {
    const answer = changed[line.key];
    const name = nameOf(line);
    const hints = [
      line.joint ? COPY.jointHint : null,
      line.category === "income" ? COPY.incomeHint : null,
      line.changes.length > 0 ? COPY.replacesLater : null,
    ];
    return (
      <fieldset aria-label={name} className={yearAnswer()} key={line.key}>
        <SegmentedControl
          id={`plan-next-${line.key}`}
          legend={COPY.sameOrChanges(name)}
          options={SAME_OR_CHANGES}
          value={answer ? "changes" : "same"}
          onValueChange={(value) => change(line.key, value === "changes" ? NOT_ANSWERED : null)}
        />
        <p className={yearNote()}>
          {line.amount === null ? COPY.notSet : COPY.now(line.amount, line.frequency)}
        </p>
        {laterNotes(line)}
        {answer ? (
          <>
            <FormField
              required
              error={errorOf(line.key, "amount")}
              hint={hints.filter(Boolean).join(" ") || undefined}
              id={nextYearFieldId(draft, { part: "line", key: line.key, field: "amount" })}
              label={COPY.newAmount[line.frequency]}
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  value={answer.amount}
                  onValueChange={(amount) => change(line.key, { ...answer, amount })}
                />
              )}
            </FormField>
            {monthField(
              nextYearFieldId(draft, { part: "line", key: line.key, field: "from" }),
              errorOf(line.key, "from"),
              answer.from,
              line,
              (from) => change(line.key, { ...answer, from }),
            )}
          </>
        ) : null}
      </fieldset>
    );
  };

  const group = ({ category, lines }: NextYearDraft["rows"]["groups"][number]) => {
    const rise = nextYearRise(draft, category);
    const pickedError = errorOf(category, "picked") ?? errorOf(category, "noLine");
    const firstOpen = lines.findIndex((line) => takesRise(line, rise.from));
    const idOf = (field: "percent" | "from" | "picked") =>
      nextYearFieldId(draft, { part: "rise", key: category, field });
    return (
      <fieldset
        aria-describedby={pickedError ? `${idOf("picked")}-error` : undefined}
        className={yearAnswer()}
        key={category}
      >
        <legend className={yearLegend()}>{categoryLabel(category)}</legend>
        <FormField error={errorOf(category, "percent")} id={idOf("percent")} label={COPY.percent}>
          {(field) => (
            <PercentInput
              {...controlProps(field)}
              max={MAX_PLAN_PERCENT}
              value={rise.percent}
              onInput={(event) => {
                typed.current = event.currentTarget.value;
              }}
              onValueChange={(percent) => raise(category, { percent, isUnread: isUnread(percent) })}
            />
          )}
        </FormField>
        {monthField(idOf("from"), errorOf(category, "from"), rise.from, year, (from) =>
          raise(category, { from }),
        )}
        <p className={yearNote()}>{COPY.whichLines}</p>
        {lines.map((line, index) => {
          const can = takesRise(line, rise.from);
          const note = nextYearLineNote(line, risenAmounts(line, rise), can);
          return (
            <Checkbox
              checked={can && rise.picked.includes(line.key)}
              hint={note}
              disabled={!can}
              id={index === firstOpen ? idOf("picked") : `${idOf("picked")}-${index}`}
              key={line.key}
              label={nameOf(line)}
              onChange={(event) =>
                raise(category, {
                  picked: event.target.checked
                    ? [...rise.picked, line.key]
                    : rise.picked.filter((key) => key !== line.key),
                })
              }
            />
          );
        })}
        {pickedError ? (
          <InlineAlert id={`${idOf("picked")}-error`} tone="danger">
            {pickedError}
          </InlineAlert>
        ) : null}
      </fieldset>
    );
  };

  const isEmpty = [
    rows.income,
    rows.housing,
    rows.groups,
    rows.renewals,
    rows.oneOffs,
    rows.planned,
  ].every((part) => part.length === 0);

  return (
    <>
      <p className={yearNote()}>{COPY.years(year)}</p>
      {isEmpty ? <InlineAlert tone="info">{COPY.empty}</InlineAlert> : null}
      {rows.income.length > 0 ? (
        <Part id="income" title={COPY.income}>
          {rows.income.map(asked)}
        </Part>
      ) : null}
      {rows.housing.length > 0 ? (
        <Part id="housing" title={COPY.housing}>
          {rows.housing.map(asked)}
        </Part>
      ) : null}
      {rows.groups.length > 0 ? (
        <Part id="groups" title={COPY.groups}>
          {rows.groups.map(group)}
        </Part>
      ) : null}
      {rows.renewals.length > 0 ? (
        <Part id="renewals" title={COPY.renewals}>
          {rows.renewals.map((line) => (
            <div className={yearAnswer()} key={line.key}>
              <p className={yearNote()}>
                {COPY.billDue(nameOf(line), line.due)}.{" "}
                {line.amount === null ? COPY.notSet : COPY.renewalNow(line.amount)}
              </p>
              {laterNotes(line)}
              <FormField
                error={errorOf(line.key, "amount")}
                hint={[
                  line.joint ? COPY.jointHint : null,
                  line.changes.length > 0 ? COPY.replacesLaterBill : null,
                  COPY.renewalHint,
                ]
                  .filter(Boolean)
                  .join(" ")}
                id={nextYearFieldId(draft, { part: "line", key: line.key, field: "amount" })}
                label={COPY.renewalNext(nameOf(line))}
              >
                {(field) => (
                  <CurrencyInput
                    {...controlProps(field)}
                    value={changed[line.key]?.amount ?? null}
                    onInput={(event) => {
                      typed.current = event.currentTarget.value;
                    }}
                    onValueChange={(amount) =>
                      change(
                        line.key,
                        amount === null && !isUnread(amount) ? null : { amount, from: null },
                      )
                    }
                  />
                )}
              </FormField>
            </div>
          ))}
        </Part>
      ) : null}
      {rows.oneOffs.length > 0 ? (
        <Part id="one-offs" title={COPY.oneOffs}>
          {rows.oneOffs.map((cost) => (
            <Checkbox
              checked={draft.again.includes(cost.key)}
              hint={COPY.oneOff(nameOf(cost), cost.amount, cost.was)}
              id={`plan-next-again-${cost.key}`}
              key={cost.key}
              label={COPY.oneOffAgain(nameOf(cost), cost.next)}
              onChange={(event) =>
                onDraft({
                  ...draft,
                  again: event.target.checked
                    ? [...draft.again, cost.key]
                    : draft.again.filter((key) => key !== cost.key),
                })
              }
            />
          ))}
        </Part>
      ) : null}
      {rows.ending.length > 0 ? (
        <Part id="ending" title={COPY.ending}>
          <p className={yearNote()}>{COPY.endingHint}</p>
          <ul className={yearList()}>
            {rows.ending.map((line) => (
              <li className={yearNote()} key={line.key}>
                {COPY.ends(nameOf(line), line.month)}
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
      {rows.planned.map((line) => (
        <p className={yearNote()} key={line.key}>
          {COPY.planned(nameOf(line))}
        </p>
      ))}
      <p className={yearNote()}>{COPY.leftOut}</p>
      {hasChanges ? (
        <div className={yearPart()} data-testid="plan-next-totals" id="plan-next-totals">
          <Totals totals={totals} year={year} />
        </div>
      ) : null}
    </>
  );
};
