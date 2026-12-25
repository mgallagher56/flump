import { Button, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { formatInviteDate } from "~/features/invites/inviteFormat";
import { LinkToCopy } from "../LinkToCopy/LinkToCopy";
import { linkNote } from "../LinkToCopy/LinkToCopy.styles";
import { linkActions, linkStack } from "./InvitationLink.styles";

type InvitationLinkPending = "create" | "cancel" | null;

export interface InvitationLinkProps {
  /** The link just made. Shown here once: it is never stored and cannot be shown again. */
  link: string | null;
  /** When the person's open link stops working, or null when they have none. */
  expiresAt: string | null;
  /** Whether a new link can be made now; true unless said. */
  canCreate?: boolean;
  /** Said before a first link is made, a paragraph each. */
  intro?: ReadonlyArray<string>;
  pending: InvitationLinkPending;
  error: string | null;
  onCreate: () => void;
  onCancel: () => void;
}

/**
 * A private link to pass on: Flump makes it and sends nothing. It is shown once with a Copy button;
 * afterwards only when it stops working shows, with Cancel. Making a new link replaces the old one.
 */
export const InvitationLink: FC<InvitationLinkProps> = ({
  link,
  expiresAt,
  canCreate = true,
  intro = [],
  pending,
  error,
  onCreate,
  onCancel,
}) => {
  const busy = pending !== null;

  const makeButton = (label: string) =>
    canCreate ? (
      <Button disabled={busy} type="button" variant="primary" onClick={onCreate}>
        {pending === "create" ? "Making link…" : label}
      </Button>
    ) : null;
  const cancelButton = (
    <Button disabled={busy} type="button" variant="outline" onClick={onCancel}>
      {pending === "cancel" ? "Cancelling…" : "Cancel link"}
    </Button>
  );

  return (
    <div className={linkStack()}>
      {link ? (
        <>
          <LinkToCopy label="Invitation link" link={link} />
          <p className={linkNote()}>
            {expiresAt
              ? `It works once and stops working on ${formatInviteDate(expiresAt)}.`
              : "It works once."}{" "}
            It will not be shown again.
          </p>
          <div className={linkActions()}>{cancelButton}</div>
        </>
      ) : expiresAt ? (
        <>
          <p className={linkNote()}>
            Your link stops working on {formatInviteDate(expiresAt)}.
            {canCreate ? " It cannot be shown again. A new link replaces it." : null}
          </p>
          <div className={linkActions()}>
            {makeButton("Make a new link")}
            {cancelButton}
          </div>
        </>
      ) : (
        <>
          {intro.map((text) => (
            <p className={linkNote()} key={text}>
              {text}
            </p>
          ))}
          <div className={linkActions()}>{makeButton("Make a link")}</div>
        </>
      )}
      {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
    </div>
  );
};
