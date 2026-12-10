import { ClipboardList } from "@flump/icons/web";
import { Button, Icon, VisuallyHidden } from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { row, rowIcon, rowText } from "../CheckInRow/CheckInRow.styles";

/** Where "Log work" goes: the invoicing page, opened at its add form with the description focused. */
export const LOG_WORK_ROUTE = "/app/invoicing#log-work";

export const WORK_LOG_ROW_COPY = {
  heading: "Work log and invoicing",
  line: "Log hours as you go, then invoice from them.",
  action: "Log work",
} as const;

/**
 * Home's quick way to log self-employed work (owner choice, 10 Dec 2026): one line and one button
 * that opens the add form on Work log and invoicing. The dashboard shows it only to people who
 * work for themselves (`isSelfEmployedWorkVisible`). Drawn like the check-in row beside it, without
 * the pointer light, which stays on the check-in row and the section cards (G14). The heading is
 * for screen readers.
 */
export const WorkLogRow: FC = () => {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={row()}
      data-card=""
      data-elevation="resting"
      data-grain="standard"
      data-material="plain"
      data-radius="card"
      data-testid="home-work-log-row"
      id="home-work-log-row"
    >
      <VisuallyHidden>
        <h2 id={headingId}>{WORK_LOG_ROW_COPY.heading}</h2>
      </VisuallyHidden>
      <span className={rowIcon()}>
        <Icon icon={ClipboardList} size="md" />
      </span>
      <p className={rowText()}>{WORK_LOG_ROW_COPY.line}</p>
      <Button asChild size="sm" variant="outline">
        <Link to={LOG_WORK_ROUTE}>{WORK_LOG_ROW_COPY.action}</Link>
      </Button>
    </section>
  );
};
