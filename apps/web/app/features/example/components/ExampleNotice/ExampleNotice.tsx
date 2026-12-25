import { EXAMPLE_NOTICE } from "@flump/copy/example";
import { Button, ButtonLink, Dialog } from "@repo/ui";
import type { DialogStandInProps } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";

/**
 * "This is an example": opens in place of every form, and after anything else that would save, while
 * somebody looks around with an example.
 */
export const ExampleNotice: FC<DialogStandInProps> = ({ open, onOpenChange, returnFocusTo }) => (
  <Dialog
    readOnly
    description={EXAMPLE_NOTICE.message}
    footer={
      <>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          {EXAMPLE_NOTICE.keepLooking}
        </Button>
        <ButtonLink asChild>
          <Link to="/signup">{EXAMPLE_NOTICE.createAccount}</Link>
        </ButtonLink>
      </>
    }
    id="example-notice"
    open={open}
    returnFocusTo={returnFocusTo}
    title={EXAMPLE_NOTICE.title}
    onOpenChange={onOpenChange}
  >
    {null}
  </Dialog>
);
