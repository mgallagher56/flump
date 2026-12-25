import { Heading } from "@repo/ui";
import { useId } from "react";
import type { FC, ReactNode } from "react";
import {
  line,
  lineAmount,
  lineName,
  lineNote,
  list,
  section,
  sectionHead,
} from "./ClearViewSection.styles";

export interface ClearViewLine {
  id: string;
  name: string;
  /** Smaller words under the name, such as the person's share. */
  note?: string | null;
  amount: string;
}

/** Names on the left and amounts on the right, one line each, with the total last. */
export const ClearViewLines: FC<{
  lines: ReadonlyArray<ClearViewLine>;
  total?: ClearViewLine;
  labelledBy: string;
}> = ({ lines, total, labelledBy }) => (
  <ul aria-labelledby={labelledBy} className={list()}>
    {[...lines, ...(total ? [total] : [])].map((item) => (
      <li className={line({ total: item === total || undefined })} key={item.id}>
        <span className={lineName()}>
          {item.name}
          {item.note ? <span className={lineNote()}>{item.note}</span> : null}
        </span>{" "}
        <span className={lineAmount()}>{item.amount}</span>
      </li>
    ))}
  </ul>
);

export interface ClearViewSectionProps {
  title: string;
  /** `h3` for a section inside another. */
  as?: "h2" | "h3";
  /** The id of the heading above it, read out first where two sections share a title. */
  within?: string | undefined;
  /** Beside the heading: the way to change the figures. */
  action?: ReactNode;
  /** Given the heading's id, to name the lists in the section. */
  children: (headingId: string) => ReactNode;
}

/** A heading over a plain rule, with what belongs to it below. */
export const ClearViewSection: FC<ClearViewSectionProps> = ({
  title,
  as = "h2",
  within,
  action,
  children,
}) => {
  const headingId = useId();
  return (
    <section aria-labelledby={within ? `${within} ${headingId}` : headingId} className={section()}>
      <div className={sectionHead()}>
        <Heading as={as} id={headingId} size="md">
          {title}
        </Heading>
        {action}
      </div>
      {children(headingId)}
    </section>
  );
};
