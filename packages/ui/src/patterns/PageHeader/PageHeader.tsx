import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import type { IllustrationScene } from "../../primitives/Illustration/Illustration.scenes";
import { OrbGroup, useOrbArea } from "../OrbGroup/OrbGroup";
import type { OrbArea } from "../OrbGroup/OrbGroup";
import {
  pageHeaderAside,
  pageHeaderBadge,
  pageHeaderContainer,
  pageHeaderDescription,
  pageHeaderOrbs,
  pageHeaderText,
  pageHeaderTitle,
} from "./PageHeader.styles";

export interface PageHeaderProps {
  /** Plain, sentence-case page title. Renders the page `h1`. */
  title: string;
  /** One line under the title, at most one sentence and no figures (E16 P13). */
  description?: string;
  /** @deprecated Use `description`. Kept so existing screens keep working. */
  subtitle?: string;
  /**
   * The one actions slot: one primary button (the page's only primary, E16 P7.4) and at most one
   * secondary, under the description. Anything more belongs in the page body or a menu.
   */
  actions?: ReactNode;
  /**
   * Quiet status pill beside the actions, for example "Sample data". A string renders the
   * standard outlined pill; pass a node to supply your own.
   */
  badge?: ReactNode;
  /**
   * The area whose orbs sit top right (A4). Omit to use the area the app shell provides; outside
   * the app (no area) there are none, and Settings never has them.
   */
  orbs?: OrbArea;
  /**
   * The page icon went with the redesign (G10, Q1 ruled 2 Dec 2026) and nothing is drawn. On a
   * phone, a header that had one keeps the extra 8px under the title the approved prototype shows
   * there (its hidden icon still took a row gap), so the pages match the reference.
   */
  illustration?: IllustrationScene;
  className?: string;
}

/**
 * The page's h1, one-line description and one actions slot, with the area's orbs top right. It
 * has no notice slot: the page's one `ProjectionNotice` sits at the foot of the first projection
 * region, never above or beside the h1 (E16 P4.1). Nothing but the app header sits above it.
 */
export const PageHeader: FC<PageHeaderProps> = ({
  title,
  description,
  subtitle,
  actions,
  badge,
  orbs,
  illustration,
  className,
}) => {
  const shellArea = useOrbArea();
  const area = orbs ?? shellArea;
  const orbArea = area && area !== "settings" ? area : undefined;
  const withOrbs = orbArea !== undefined;
  const text = description ?? subtitle;
  return (
    <header
      className={cx(pageHeaderContainer({ withOrbs }), className)}
      data-orbs={orbArea}
      data-page-header=""
      data-title-gap={illustration ? "" : undefined}
    >
      {orbArea ? <OrbGroup area={orbArea} className={pageHeaderOrbs()} /> : null}
      <div className={pageHeaderText()}>
        <h1 className={pageHeaderTitle({ withOrbs })}>{title}</h1>
        {text && <p className={pageHeaderDescription()}>{text}</p>}
      </div>
      {(badge || actions) && (
        <div className={pageHeaderAside({ afterText: Boolean(text) })}>
          {typeof badge === "string" ? <span className={pageHeaderBadge()}>{badge}</span> : badge}
          {actions}
        </div>
      )}
    </header>
  );
};

export default PageHeader;
