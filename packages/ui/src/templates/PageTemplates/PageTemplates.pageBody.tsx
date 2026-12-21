import { durations } from "@flump/tokens/native";
import type { FC, HTMLAttributes } from "react";
import { cx } from "../../../styled-system/css";
import { useDelayedPending } from "../../hooks/useDelayedPending";
import { Skeleton } from "../../primitives/Skeleton/Skeleton";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import {
  pageBody,
  pageSkeletonCard,
  pageSkeletonHeader,
  pageSkeletonHero,
  pageSkeletonKpis,
} from "./PageTemplates.styles";

/* -------------------------------------------------------------------------------------------- */
/* Page building blocks (E16 P12, P13). These are exported for app pages, unlike the templates.  */
/* They live apart from the templates so a page shell that renders them loads no sample figures  */
/* or finance engine code (the templates draw on @flump/finance-engine).                         */
/* -------------------------------------------------------------------------------------------- */

export type PageBodyProps = HTMLAttributes<HTMLDivElement>;

/**
 * The one page wrapper (plan P13): content at most 1200px wide (`sizes.page.max`), gutters of 16px
 * at 375, 24px from `md` and 40px from `lg`, 20px (32px from `lg`) above the h1, and 36px between
 * sections. Children render in the P13 order: `PageHeader`, `HeroFigure`, `KpiStrip`, "Your
 * details", `ScenarioZone`, drawers. It is a plain `div` because `AppShell` already supplies the
 * `main` landmark.
 *
 * Gutters and top space are applied exactly once. A shell that already pads its content marks
 * that element with `data-page-shell`, and `PageBody` adds only what the shell leaves short of
 * the P13 values:
 * - `data-page-shell=""` (AppShell's `main`): the shell pads with the same 16/24/40px gutters and
 *   20/32px top space, so `PageBody` adds none and keeps only the width cap and section gap.
 * - `data-page-shell="web"` (the apps/web root `main`, whose wrapper pads 12/24px at the sides and
 *   which pads 16/24px on top): `PageBody` adds 4px at 375 and 16px from `lg` at the sides, and
 *   4px at 375 and 8px from `lg` on top; from `md` to `lg` a -4px top margin takes the shell's
 *   24px down to P13's 20px. That main pads the section gap at the bottom for every page, with
 *   or without `PageBody`, so `PageBody` adds no bottom padding there. Pages that do not use
 *   `PageBody` are otherwise unaffected by the attribute.
 * Outside a shell (a signed-out page, a story) `PageBody` supplies everything itself. If a shell's
 * padding changes, update the matching rule in `pageBody`; when it is removed, drop the attribute
 * and `PageBody` becomes the only source of gutters.
 */
export const PageBody: FC<PageBodyProps> = ({ className, ...props }) => (
  <div className={cx(pageBody, className)} {...props} />
);

export interface PageSkeletonProps {
  /**
   * Milliseconds to wait before showing the skeleton, so a fast loader never flashes it (P12.1).
   * Defaults to `durations.pendingDelay` (200). Pass 0 to show it at once.
   */
  delayMs?: number;
  /** Visually hidden loading message. Defaults to "Loading page". */
  label?: string;
  className?: string;
}

/**
 * The loading placeholder every route shows while its loader is pending (plan P12.1): header, hero
 * block, 3 KPI cards and 2 cards, laid out in `PageBody`. Built from `Skeleton`, so it pulses
 * only when motion is allowed. Draws nothing until `delayMs` has passed. A visually hidden
 * `role="status"` region is mounted from the start and gets `label` when the skeleton appears, so
 * screen readers announce it; `aria-busy` sits on the skeleton container only, never on the live
 * region (a busy live region is not announced).
 */
export const PageSkeleton: FC<PageSkeletonProps> = ({
  delayMs = durations.pendingDelay,
  label = "Loading page",
  className,
}) => {
  // The shared loading timer, so this skeleton keeps the same delay as every other loading state.
  const delayed = useDelayedPending(true, { delayMs: Math.max(delayMs, 0) });
  const visible = delayMs <= 0 || delayed;

  return (
    <>
      {/* A persistent live region: mounted empty, so the label is announced when it appears. */}
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree. */}
      <VisuallyHidden data-testid="page-skeleton-status" id="page-skeleton-status" role="status">
        {visible ? label : ""}
      </VisuallyHidden>
      {visible ? (
        <PageBody
          aria-busy="true"
          className={className}
          data-testid="page-skeleton"
          id="page-skeleton"
        >
          <div className={pageSkeletonHeader}>
            <Skeleton shape="line" />
            <Skeleton />
          </div>
          <Skeleton className={pageSkeletonHero} shape="block" size="md" />
          <div className={pageSkeletonKpis}>
            {[1, 2, 3].map((n) => (
              <div
                aria-hidden="true"
                className={pageSkeletonCard}
                data-testid="page-skeleton-kpi"
                // Numbered, because an id must be unique on the page.
                id={`page-skeleton-kpi-${n}`}
                key={n}
              >
                <Skeleton />
                <Skeleton shape="line" />
              </div>
            ))}
          </div>
          {[1, 2].map((n) => (
            <div
              aria-hidden="true"
              className={pageSkeletonCard}
              data-testid="page-skeleton-card"
              id={`page-skeleton-card-${n}`}
              key={n}
            >
              <Skeleton shape="line" />
              <Skeleton lines={3} />
            </div>
          ))}
        </PageBody>
      ) : null}
    </>
  );
};
