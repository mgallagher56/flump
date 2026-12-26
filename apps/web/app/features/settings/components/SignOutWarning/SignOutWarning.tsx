import { SIGN_OUT_WARNING } from "@flump/copy/signOut";
import { Button, Dialog } from "@repo/ui";
import type { FC } from "react";
import { Form } from "react-router";
import type { SignOutWarningKind } from "~/features/auto-sign-out/signInWatch";
import { warningWords } from "./SignOutWarning.styles";

const STAY_ID = "sign-out-warning-stay";

export interface SignOutWarningProps {
  kind: SignOutWarningKind;
  onStay: () => void;
}

export const SignOutWarning: FC<SignOutWarningProps> = ({ kind, onStay }) => {
  const { title, body, stay } = SIGN_OUT_WARNING[kind];
  return (
    <Dialog
      open
      readOnly
      footer={
        <>
          <Form action="/logout" method="post">
            <Button type="submit" variant="ghost">
              {SIGN_OUT_WARNING.signOut}
            </Button>
          </Form>
          <Button data-testid={STAY_ID} id={STAY_ID} type="button" onClick={onStay}>
            {stay}
          </Button>
        </>
      }
      id="sign-out-warning"
      initialFocus={() => document.getElementById(STAY_ID)}
      size="sm"
      title={title}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onStay();
        }
      }}
    >
      <p className={warningWords()}>{body}</p>
    </Dialog>
  );
};
