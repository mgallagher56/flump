import { Icon } from "@repo/ui";
import { ArrowLeft } from "lucide-react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { backLink } from "./BackLink.styles";

type BackLinkProps = {
  /** "Back to accounts": the parent page's name, in sentence case. */
  children: ReactNode;
  id?: string;
  "data-testid"?: string;
} & (
  | {
      /** The parent page. */
      to: string;
      onClick?: never;
      disabled?: never;
    }
  | {
      /** Leaves a flow shown in place on its parent page; the parent page is already the URL. */
      onClick: () => void;
      /** While the flow saves something it must see the answer to. */
      disabled?: boolean;
      to?: never;
    }
);

/**
 * The app's one pattern for the way back from a sub-page or a flow to its main page: a quiet
 * "Back to …" line above the heading. Not breadcrumbs: every app page sits one level below a main
 * page the menu already names, so a trail would only repeat the menu.
 */
export const BackLink: FC<BackLinkProps> = ({ children, id, "data-testid": testId, ...rest }) => {
  const content = (
    <>
      <Icon icon={ArrowLeft} size="sm" />
      {children}
    </>
  );
  if (rest.to !== undefined) {
    return (
      <Link className={backLink()} data-testid={testId} id={id} to={rest.to}>
        {content}
      </Link>
    );
  }
  return (
    <button
      className={backLink()}
      data-testid={testId}
      disabled={rest.disabled}
      id={id}
      type="button"
      onClick={rest.onClick}
    >
      {content}
    </button>
  );
};
