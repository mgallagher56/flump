import { FEATURE_REVIEW_STEPS } from "@flump/api-contract";
import type { FeatureReviewDto } from "@flump/api-contract";
import { Trash2 } from "@flump/icons/web";
import { Button, Icon, StatusBadge, VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import { formatRolloutDate, STEP_LABEL } from "../../rolloutAdmin";
import {
  checklistLink,
  checklistReview,
  checklistReviewDetail,
  checklistReviewMain,
  checklistReviewMeta,
  checklistReviews,
  checklistRoot,
  checklistStep,
  checklistStepTitle,
} from "./ReviewChecklist.styles";

export interface ReviewChecklistProps {
  /** The area's name, read after each control so every row's buttons are told apart. */
  featureName: string;
  /** The area's review records, newest first. */
  reviews: ReadonlyArray<FeatureReviewDto>;
  /** Deletes one review record. */
  onDelete: (id: string) => void;
  /** The record being deleted, if any. */
  pendingId?: string | null;
}

/**
 * The review gate for one area: every step in order, each with the records kept for it (who
 * checked it, the date, a link and a note) and Delete, or "Not recorded" when it has none.
 */
export const ReviewChecklist: FC<ReviewChecklistProps> = ({
  featureName,
  reviews,
  onDelete,
  pendingId = null,
}) => (
  <ul aria-label={`Review steps for ${featureName}`} className={checklistRoot()}>
    {FEATURE_REVIEW_STEPS.map((step) => {
      const records = reviews.filter((review) => review.step === step);
      return (
        <li className={checklistStep()} key={step}>
          <span className={checklistStepTitle()}>
            {STEP_LABEL[step]}
            <StatusBadge size="sm" variant={records.length > 0 ? "positive" : "neutral"}>
              {records.length > 0 ? "Recorded" : "Not recorded"}
            </StatusBadge>
          </span>
          {records.length > 0 ? (
            <ul className={checklistReviews()}>
              {records.map((review) => {
                const date = formatRolloutDate(review.checkedOn);
                const deleting = pendingId === review.id;
                return (
                  <li className={checklistReview()} key={review.id}>
                    <div className={checklistReviewMain()}>
                      <span className={checklistReviewMeta()}>
                        {`Checked by ${review.checkedBy} on ${date}`}
                      </span>
                      {review.link ? (
                        <a
                          className={checklistLink()}
                          href={review.link}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {review.link}
                          <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                        </a>
                      ) : null}
                      {review.note ? (
                        <p className={checklistReviewDetail()}>{review.note}</p>
                      ) : null}
                    </div>
                    <Button
                      disabled={deleting}
                      size="sm"
                      type="button"
                      variant="dangerSubtle"
                      onClick={() => onDelete(review.id)}
                    >
                      <Icon icon={Trash2} size="sm" stamp="small" />
                      {deleting ? "Deleting…" : "Delete"}
                      <VisuallyHidden>
                        {` ${STEP_LABEL[step]} record for ${featureName}, ${date}`}
                      </VisuallyHidden>
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </li>
      );
    })}
  </ul>
);
