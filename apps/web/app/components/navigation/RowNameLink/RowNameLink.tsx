import { Icon } from "@repo/ui";
import { ChevronRight } from "lucide-react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { rowNameChevron, rowNameLink } from "./RowNameLink.styles";

interface RowNameLinkProps {
  /** The item's own page, for example `/app/accounts/<id>`. */
  to: string;
  /** The item's name, as the row shows it. */
  children: ReactNode;
  "data-testid"?: string;
}

/**
 * The name at the start of a list row that opens the item's page, ending in a chevron. A real link
 * (not a button that navigates), so it opens in a new tab and a screen reader calls it a link.
 */
export const RowNameLink: FC<RowNameLinkProps> = ({ to, children, "data-testid": testId }) => (
  <Link className={rowNameLink()} data-testid={testId} to={to}>
    {children}
    <span aria-hidden="true" className={rowNameChevron()}>
      <Icon icon={ChevronRight} size="sm" />
    </span>
  </Link>
);
