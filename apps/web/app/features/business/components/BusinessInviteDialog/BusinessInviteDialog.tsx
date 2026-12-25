import type { BusinessPersonDto } from "@flump/api-contract";
import { BUSINESS_INVITE as COPY, inviteBusinessPersonTitle } from "@flump/copy/businessPeople";
import { Dialog } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { SignInAgainButton } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { InvitationLink } from "~/features/invites/components/InvitationLink/InvitationLink";
import { BUSINESS_PEOPLE_PATH } from "~/features/sign-in/returnPaths";
import type { BusinessIntent, BusinessInvitationAnswer } from "../../business";
import { inviteBody } from "./BusinessInviteDialog.styles";

export interface BusinessInviteDialogProps {
  open: boolean;
  person: BusinessPersonDto;
  onClose: () => void;
}

export const BusinessInviteDialog: FC<BusinessInviteDialogProps> = ({ open, person, onClose }) => (
  <Dialog
    id="business-invite"
    open={open}
    size="sm"
    title={inviteBusinessPersonTitle(person.name)}
    onOpenChange={(next) => {
      if (!next) {
        onClose();
      }
    }}
  >
    <PersonLink key={person.id} person={person} />
  </Dialog>
);

const PersonLink: FC<{ person: BusinessPersonDto }> = ({ person }) => {
  const make = useFetcher<BusinessInvitationAnswer>();
  const cancel = useFetcher<BusinessInvitationAnswer>();
  const [last, setLast] = useState<"make" | "cancel">("make");
  const send = (fetcher: typeof make, intent: BusinessIntent) =>
    void fetcher.submit({ intent, id: person.id }, { method: "post" });

  const latest = last === "make" ? make : cancel;
  const answer = latest.state === "idle" ? latest.data : undefined;
  const made = make.state === "idle" && make.data?.expiresAt === person.invitedUntil;
  return (
    <div className={inviteBody()}>
      <InvitationLink
        error={answer?.error ?? null}
        expiresAt={person.invitedUntil}
        intro={COPY.intro}
        link={(made && make.data?.link) || null}
        pending={make.state !== "idle" ? "create" : cancel.state !== "idle" ? "cancel" : null}
        onCancel={() => {
          setLast("cancel");
          send(cancel, "cancel-invitation");
        }}
        onCreate={() => {
          setLast("make");
          send(make, "create-invitation");
        }}
      />
      {answer?.signInAgain ? <SignInAgainButton returnPath={BUSINESS_PEOPLE_PATH} /> : null}
    </div>
  );
};
