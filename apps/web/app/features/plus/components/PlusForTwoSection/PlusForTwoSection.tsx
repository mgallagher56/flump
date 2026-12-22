import { PLUS_INVITATION_TTL_DAYS, PLUS_REMOVAL_NOTICE_DAYS } from "@flump/api-contract";
import type { PlusSharingResponse } from "@flump/api-contract";
import { PLUS_FOR_TWO, PLUS_FOR_TWO_LEAVE, PLUS_FOR_TWO_REMOVE } from "@flump/copy/plusForTwo";
import { UserPlus } from "@flump/icons/web";
import { Button, Card, ConfirmDialog, PageSection } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { InvitationLink } from "~/features/invites/components/InvitationLink/InvitationLink";
import { PLUS_PAGE_PATH } from "~/features/plus/plusCopy";
import { PLUS_SHARING_INTENT } from "~/features/plus/plusSharing";
import type {
  PlusSharingActionData,
  PlusSharingIntent,
  PlusSharingState,
} from "~/features/plus/plusSharing";
import { usePlusForTwoOn, usePlusOn } from "~/features/plus/usePlusOn";
import { forTwoCard, forTwoText } from "./PlusForTwoSection.styles";

export interface PlusForTwoSectionProps {
  /** The caller's side of a plan for two; null when it could not be read. */
  sharing: PlusSharingState;
  /** Their Plus is from somebody else's plan, so a failed read is said whatever the flag says. */
  shared?: boolean;
}

/** One settings write for a plan for two: whether it is running, and what its last answer was. */
function useSharingWrite() {
  const fetcher = useFetcher<PlusSharingActionData>();
  const answer: PlusSharingActionData | undefined =
    fetcher.state === "idle" ? fetcher.data : undefined;
  return {
    send: (intent: PlusSharingIntent): void => {
      void fetcher.submit({ intent }, { method: "post" });
    },
    running: fetcher.state === "idle" ? null : fetcher.formData?.get("intent"),
    answer: answer?.ok ? answer : null,
    error: answer && "error" in answer ? answer.error : null,
  };
}

/** The words of a "are you sure" for one person's place, from `@flump/copy/plusForTwo`. */
interface EndPlaceProps {
  id: string;
  intent: PlusSharingIntent;
  words: Record<"button" | "title" | "confirm" | "pending" | "cancel", string>;
  description: string;
}

/** Ends a place on a plan, after one check that the press was meant. */
const EndPlace: FC<EndPlaceProps> = ({ id, intent, words, description }) => {
  const [open, setOpen] = useState(false);
  // An earlier try's error is not about the one the person is deciding on now.
  const [tried, setTried] = useState(false);
  const write = useSharingWrite();
  return (
    <div>
      <Button
        id={id}
        size="sm"
        type="button"
        variant="outline"
        onClick={() => {
          setTried(false);
          setOpen(true);
        }}
      >
        {words.button}
      </Button>
      <ConfirmDialog
        cancelLabel={words.cancel}
        confirmLabel={words.confirm}
        description={description}
        error={tried ? write.error : null}
        id={`${id}-dialog`}
        open={open && !write.answer}
        pending={write.running !== null}
        pendingLabel={words.pending}
        scope="single"
        title={words.title}
        onConfirm={() => {
          setTried(true);
          write.send(intent);
        }}
        onOpenChange={setOpen}
      />
    </div>
  );
};

/** The payer's link for the second place. */
const SecondPlaceLink: FC<{ expiresAt: string | null; canMake: boolean }> = ({
  expiresAt,
  canMake,
}) => {
  const make = useSharingWrite();
  const cancel = useSharingWrite();
  const [last, setLast] = useState<"make" | "cancel">("make");
  // The link is in this answer only. It shows while it is still the open one: not once it is
  // cancelled, used or replaced, but still after a cancel that failed.
  const made = make.answer?.link && make.answer.expiresAt === expiresAt ? make.answer : null;
  return (
    <InvitationLink
      canCreate={canMake}
      error={(last === "make" ? make : cancel).error}
      expiresAt={expiresAt}
      link={made?.link ?? null}
      pending={make.running ? "create" : cancel.running ? "cancel" : null}
      onCancel={() => {
        setLast("cancel");
        cancel.send(PLUS_SHARING_INTENT.cancelLink);
      }}
      onCreate={() => {
        setLast("make");
        make.send(PLUS_SHARING_INTENT.createLink);
      }}
    />
  );
};

/** The payer's side: the second place, or a link for it. */
const PayerCard: FC<{ sharing: PlusSharingResponse; onSale: boolean }> = ({ sharing, onSale }) => {
  const { paysForTwo, secondPerson, invitation } = sharing;
  if (secondPerson) {
    return (
      <Card grain="standard" className={forTwoCard()} id="plus-second-person">
        <p className={forTwoText()}>
          {secondPerson.endsAt
            ? PLUS_FOR_TWO.endsForThem(secondPerson.endsAt)
            : paysForTwo
              ? PLUS_FOR_TWO.joined(secondPerson.joinedAt)
              : PLUS_FOR_TWO.ended}
        </p>
        {secondPerson.endsAt ? null : (
          <EndPlace
            description={PLUS_FOR_TWO_REMOVE[paysForTwo ? "description" : "endedDescription"](
              PLUS_REMOVAL_NOTICE_DAYS,
            )}
            id="plus-remove"
            intent={PLUS_SHARING_INTENT.remove}
            words={PLUS_FOR_TWO_REMOVE}
          />
        )}
      </Card>
    );
  }
  return (
    <Card grain="standard" className={forTwoCard()} id="plus-invitation">
      <p className={forTwoText()}>
        {onSale ? PLUS_FOR_TWO.invite(PLUS_INVITATION_TTL_DAYS) : PLUS_FOR_TWO.inviteClosed}
      </p>
      <SecondPlaceLink canMake={onSale} expiresAt={invitation?.expiresAt ?? null} />
    </Card>
  );
};

/**
 * Settings' plan for two, under "Your plan": the payer's second place (make a link, see that it is
 * taken, take it back), and for the second person that somebody else pays and how to leave. Neither
 * is told who the other is. The ways out show whatever the `plusForTwo` flag says; nothing shows
 * while `plus` is off, or to somebody a plan for two has nothing to do with.
 */
export const PlusForTwoSection: FC<PlusForTwoSectionProps> = ({ sharing, shared = false }) => {
  const plusOn = usePlusOn();
  const onSale = usePlusForTwoOn();
  if (!plusOn || (sharing === null && !onSale && !shared)) {
    return null;
  }
  const paidForByOther = sharing?.paidForByOther ?? null;
  // A place outlives the plan for a while, so somebody can hold one on a plan that has ended.
  const hasPlaces = sharing !== null && (sharing.paysForTwo || sharing.secondPerson !== null);
  const canMove = onSale && sharing !== null && !sharing.paysForTwo && sharing.canMoveTo.length > 0;
  if (sharing !== null && !hasPlaces && !paidForByOther && !canMove) {
    return null;
  }
  return (
    <PageSection
      description={
        sharing?.paysForTwo
          ? PLUS_FOR_TWO.payerDescription
          : hasPlaces
            ? PLUS_FOR_TWO.endedDescription
            : undefined
      }
      headingId="settings-plus-for-two-heading"
      icon={UserPlus}
      id="settings-plus-for-two"
      title={PLUS_FOR_TWO.title}
      tone="neutral"
    >
      {sharing === null ? (
        <Card grain="standard">
          <p className={forTwoText()}>{PLUS_FOR_TWO.unavailable}</p>
        </Card>
      ) : null}
      {sharing !== null && hasPlaces ? <PayerCard onSale={onSale} sharing={sharing} /> : null}
      {canMove ? (
        <Card grain="standard" className={forTwoCard()} id="plus-can-move">
          <p className={forTwoText()}>{PLUS_FOR_TWO.canMove}</p>
          <div>
            <Button asChild size="sm" variant="outline">
              <a href={PLUS_PAGE_PATH}>{PLUS_FOR_TWO.seePlan}</a>
            </Button>
          </div>
        </Card>
      ) : null}
      {paidForByOther ? (
        <Card grain="standard" className={forTwoCard()} id="plus-paid-by-other">
          <p className={forTwoText()}>{PLUS_FOR_TWO.memberDescription}</p>
          <p className={forTwoText()}>
            {paidForByOther.endsAt
              ? PLUS_FOR_TWO_LEAVE.ends(paidForByOther.endsAt)
              : PLUS_FOR_TWO_LEAVE.line}
          </p>
          <EndPlace
            description={PLUS_FOR_TWO_LEAVE.description}
            id="plus-leave"
            intent={PLUS_SHARING_INTENT.leave}
            words={PLUS_FOR_TWO_LEAVE}
          />
        </Card>
      ) : null}
    </PageSection>
  );
};
