import { HOUSEHOLD_JOIN } from "@flump/copy/household";
import { Link2 } from "@flump/icons/web";
import {
  Button,
  Card,
  controlProps,
  FormField,
  InlineAlert,
  LiveRegion,
  PageSection,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { formatInviteDate } from "~/features/invites/inviteFormat";
import { linkActions, linkInput, linkNote, linkRow, linkStack } from "./InvitationLinkPanel.styles";

type InvitationLinkPending = "create" | "cancel" | null;

export interface InvitationLinkPanelProps {
  /** The link just made. Shown here once: it is never stored and cannot be shown again. */
  link: string | null;
  /** When the person's open link stops working, or null when they have none. */
  expiresAt: string | null;
  pending: InvitationLinkPending;
  error: string | null;
  onCreate: () => void;
  onCancel: () => void;
}

/**
 * The invitation link (E34 C3): Flump makes a link and sends nothing; the person passes it on
 * themselves. The link is shown once with a Copy button; afterwards only when it stops working
 * shows, with Cancel. Making a new link replaces the old one.
 */
export const InvitationLinkPanel: FC<InvitationLinkPanelProps> = ({
  link,
  expiresAt,
  pending,
  error,
  onCreate,
  onCancel,
}) => {
  const [copied, setCopied] = useState<{ link: string; ok: boolean } | null>(null);
  const copy = async () => {
    if (!link) {
      return;
    }
    try {
      if (!navigator.clipboard) {
        throw new Error("no clipboard");
      }
      await navigator.clipboard.writeText(link);
      setCopied({ link, ok: true });
    } catch {
      setCopied({ link, ok: false });
    }
  };
  // Only about the link on screen: a new link starts with nothing said.
  const copyResult = copied?.link === link ? copied : null;
  const busy = pending !== null;

  const makeButton = (label: string) => (
    <Button disabled={busy} type="button" variant="primary" onClick={onCreate}>
      {pending === "create" ? "Making link…" : label}
    </Button>
  );
  const cancelButton = (
    <Button disabled={busy} type="button" variant="outline" onClick={onCancel}>
      {pending === "cancel" ? "Cancelling…" : "Cancel link"}
    </Button>
  );

  return (
    <PageSection
      description="Make a link and give it to the other person yourself. Flump sends nothing."
      icon={Link2}
      id="household-invitation"
      title="Invite someone to your household"
      tone="neutral"
    >
      <Card grain="standard" className={linkStack()}>
        {link ? (
          <>
            <FormField label="Invitation link">
              {(field) => (
                <div className={linkRow()}>
                  <TextInput
                    {...controlProps(field)}
                    className={linkInput()}
                    readOnly
                    value={link}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <Button type="button" variant="primary" onClick={() => void copy()}>
                    {copyResult?.ok ? "Copied" : "Copy link"}
                  </Button>
                </div>
              )}
            </FormField>
            {copyResult?.ok === false ? (
              <p className={linkNote()}>
                We could not copy the link. Select it above and copy it yourself.
              </p>
            ) : null}
            <LiveRegion
              announceInitial
              debounceMs={0}
              message={copyResult?.ok ? "Link copied" : ""}
              politeness="polite"
              visuallyHidden
            />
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
              Your link works until {formatInviteDate(expiresAt)}. It cannot be shown again. A new
              link replaces it.
            </p>
            <div className={linkActions()}>
              {makeButton("Make a new link")}
              {cancelButton}
            </div>
          </>
        ) : (
          <>
            <p className={linkNote()}>
              The other person will see your name. They see none of your figures until you choose
              what to share, and you see none of theirs until they do.
            </p>
            <p className={linkNote()}>{HOUSEHOLD_JOIN.leaveAnyTime}</p>
            <div className={linkActions()}>{makeButton("Make a link")}</div>
          </>
        )}
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      </Card>
    </PageSection>
  );
};
