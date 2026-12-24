import type { IconComponent } from "@flump/icons/web";
import { Button, Icon, usePointerLight, VisuallyHidden } from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { row, rowIcon, rowText } from "./HomeNoticeRow.styles";

export interface HomeNoticeRowProps {
  id: string;
  /** Read out only: the line says the rest. */
  heading: string;
  icon: IconComponent;
  line: string;
  action: string;
  to: string;
}

/** Something to do, at the top of Home: one line and one button. */
export const HomeNoticeRow: FC<HomeNoticeRowProps> = ({ id, heading, icon, line, action, to }) => {
  const headingId = useId();
  const lightRef = usePointerLight<HTMLElement>();
  return (
    <section
      aria-labelledby={headingId}
      className={row()}
      data-card=""
      data-elevation="resting"
      data-grain="standard"
      data-material="plain"
      data-pointer-light=""
      data-radius="card"
      data-testid={id}
      id={id}
      ref={lightRef}
    >
      <VisuallyHidden>
        <h2 id={headingId}>{heading}</h2>
      </VisuallyHidden>
      <span className={rowIcon()}>
        <Icon icon={icon} size="md" />
      </span>
      <p className={rowText()}>{line}</p>
      <Button asChild size="sm" variant="outline">
        <Link data-testid={`${id}-link`} id={`${id}-link`} to={to}>
          {action}
        </Link>
      </Button>
    </section>
  );
};
