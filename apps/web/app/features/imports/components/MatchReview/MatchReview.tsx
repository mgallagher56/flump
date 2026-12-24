import { matchFileRows, matchOptions, MATCHES } from "@flump/copy/importReview";
import { choiceOf } from "@flump/finance-engine/imports";
import type { ImportMatch, ImportPreview, MatchChoice } from "@flump/finance-engine/imports";
import { Icon, SegmentedControl, Table, TBody, Td, THead, Th, Tr, VisuallyHidden } from "@repo/ui";
import { ArrowRight } from "lucide-react";
import { useId } from "react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  amount,
  band,
  cell,
  figure,
  group,
  heading,
  record,
  root,
  side,
} from "./MatchReview.styles";

export interface MatchReviewProps {
  matches: ReadonlyArray<ImportMatch>;
  picks: Readonly<Record<string, MatchChoice>>;
  onPick: (id: string, choice: MatchChoice) => void;
  /** Null when Flump cannot say what net worth would be. */
  netWorth: NonNullable<ImportPreview["netWorth"]> | null;
  disabled?: boolean;
  /** The figures are being worked out again for a new choice. */
  loading?: boolean;
}

const AREAS = [
  { area: "accounts", title: MATCHES.accounts },
  { area: "budget", title: MATCHES.budget },
] as const;

/** Set-up answers that look like rows of the file, side by side, with which of the two to keep. */
export const MatchReview: FC<MatchReviewProps> = ({
  matches,
  picks,
  onPick,
  netWorth,
  disabled = false,
  loading = false,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const baseId = useId();

  const records = (rows: ReadonlyArray<{ name: string; value: number }>, isKept: boolean) => (
    <span className={side({ kept: isKept })}>
      {rows.map((row, i) => (
        <span className={record()} key={`${row.name}:${i}`}>
          <span>{row.name}</span>
          {isKept ? (
            <span>{formatCurrency(row.value)}</span>
          ) : (
            <span>
              <s>{formatCurrency(row.value)}</s>
              <VisuallyHidden>{`, ${MATCHES.replaced}`}</VisuallyHidden>
            </span>
          )}
        </span>
      ))}
    </span>
  );

  return (
    <div className={root()} data-testid="import-matches" id="import-matches">
      {netWorth ? (
        <dl
          aria-busy={loading}
          className={band()}
          data-testid="import-net-worth"
          id="import-net-worth"
        >
          <div className={figure()}>
            <dt>{MATCHES.netWorthNow}</dt>
            <dd className={amount()}>{formatCurrency(netWorth.now)}</dd>
          </div>
          <Icon icon={ArrowRight} size="md" />
          <div className={figure()}>
            <dt>{MATCHES.netWorthAfter}</dt>
            <dd className={amount()}>{formatCurrency(netWorth.after)}</dd>
          </div>
        </dl>
      ) : null}
      {AREAS.map(({ area, title }) => {
        const own = matches.filter((match) => match.area === area);
        return own.length === 0 ? null : (
          <section aria-labelledby={`${baseId}-${area}`} className={group()} key={area}>
            <h2 className={heading()} id={`${baseId}-${area}`}>
              {title}
            </h2>
            <Table caption={title} stacked>
              <THead>
                <Tr>
                  <Th text>{MATCHES.inFlump}</Th>
                  <Th text>{MATCHES.inFile}</Th>
                  <Th text>{MATCHES.keep}</Th>
                </Tr>
              </THead>
              <TBody>
                {own.map((match) => {
                  const choice = choiceOf(match, picks);
                  return (
                    <Tr
                      data-testid={`import-match-${match.id}`}
                      id={`import-match-${match.id}`}
                      key={match.id}
                    >
                      <Td className={cell()} label={MATCHES.inFlump} text>
                        {records([match], choice !== "file")}
                      </Td>
                      <Td className={cell()} label={MATCHES.inFile} text>
                        {records(matchFileRows(match), choice !== "saved")}
                      </Td>
                      <Td className={cell()} text>
                        <SegmentedControl
                          data-testid={`import-match-choice-${match.id}`}
                          disabled={disabled}
                          hideLegend
                          id={`import-match-choice-${match.id}`}
                          legend={MATCHES.choiceFor(match.name)}
                          onValueChange={(next) => onPick(match.id, next)}
                          options={matchOptions(match)}
                          value={choice}
                        />
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </section>
        );
      })}
    </div>
  );
};
