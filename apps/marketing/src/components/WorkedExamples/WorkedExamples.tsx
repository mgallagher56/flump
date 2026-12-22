import { Icon, VisuallyHidden } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { ChevronDown } from "lucide-react";
import { useRef } from "react";
import type { FC } from "react";
import { useCalmDetails } from "../../utils/calmDetails";
import { pounds, workedExampleCards } from "../../utils/workedExampleCards";
import type { WorkedExampleCard } from "../../utils/workedExampleCards";
import { SoftCard } from "../SoftCard/SoftCard";
import {
  amountCell,
  amountHeading,
  chevron,
  exampleList,
  exampleResult,
  exampleTitle,
  labelCell,
  labelHeading,
  noteText,
  panel,
  panelInner,
  sourceLink,
  sourceList,
  sourcesBlock,
  sourcesHeading,
  summary,
  summaryText,
  table,
  totalCell,
} from "./WorkedExamples.styles";

/** An amount; one taken off is heard as "minus", as `Money` has it. */
const Amount: FC<{ value: number; pence: boolean }> = ({ value, pence }) =>
  value < 0 ? (
    <>
      <span aria-hidden="true">{pounds(value, pence)}</span>
      <VisuallyHidden>{`minus ${pounds(-value, pence)}`}</VisuallyHidden>
    </>
  ) : (
    pounds(value, pence)
  );

const Example: FC<{ example: WorkedExampleCard; startsOpen: boolean }> = ({
  example,
  startsOpen,
}) => {
  const ref = useRef<HTMLDetailsElement>(null);
  useCalmDetails(ref);
  // Pence on every amount of an example that has any, so its columns line up.
  const pence = example.rows.some((row) => row.values.some((value) => !Number.isInteger(value)));
  return (
    <SoftCard as="li" band="canvas" data-arrive-item="" radius="panel">
      <details id={example.id} open={startsOpen} ref={ref}>
        <summary className={summary}>
          <span className={summaryText}>
            <h3 className={exampleTitle}>{example.title}</h3>
            <span className={exampleResult}>{example.result}</span>
          </span>
          <Icon className={chevron} icon={ChevronDown} size="sm" />
        </summary>
        <div className={panel} data-line-panel="">
          <div className={panelInner}>
            <p className={noteText}>{example.setup}</p>
            <table className={table}>
              <VisuallyHidden as="caption">{example.title}</VisuallyHidden>
              <thead>
                <tr>
                  <th className={labelHeading} scope="col">
                    Step
                  </th>
                  {(example.columns ?? ["Amount"]).map((column) => (
                    <th className={amountHeading} key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {example.rows.map((row) => (
                  <tr key={row.label}>
                    <th className={cx(labelCell, row.total && totalCell)} scope="row">
                      {row.label}
                    </th>
                    {row.values.map((value, index) => (
                      <td
                        className={cx(amountCell, row.total && totalCell)}
                        key={example.columns?.[index] ?? "amount"}
                      >
                        <Amount pence={pence} value={value} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {example.notes.map((note) => (
              <p className={noteText} key={note}>
                {note}
              </p>
            ))}
            <div className={sourcesBlock}>
              <h4 className={sourcesHeading}>The rules on GOV.UK</h4>
              <ul className={sourceList}>
                {example.sources.map((source) => (
                  <li key={source.href}>
                    <a
                      className={sourceLink}
                      href={source.href}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {source.label} (opens in a new tab)
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </details>
    </SoftCard>
  );
};

/**
 * The worked examples (owner, 22 December 2026: "case study style examples showing different
 * scenarios and how the figures work out"): six invented people, each a native `details` in a glass
 * card, so all of them can be read and opened without JavaScript. The title and the result show
 * while an example is closed; the first starts open. Its figures come from
 * `@flump/finance-engine/worked-examples`, which the engine's tests hold to what Flump works out.
 *
 * The table is a plain one, for the same reason `pounds` is not `Money`: sharing `Table` from
 * `@repo/ui` with this page splits it out of the area pages' chunk and puts them over their weight.
 */
export const WorkedExamples: FC = () => (
  <ul aria-label="Worked examples" className={exampleList}>
    {workedExampleCards().map((example, index) => (
      <Example example={example} key={example.id} startsOpen={index === 0} />
    ))}
  </ul>
);
