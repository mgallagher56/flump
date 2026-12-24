import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { ACCOUNTS } from "@flump/copy/accounts";
import { Button, InlineAlert } from "@repo/ui";
import { useState } from "react";
import type { ComponentProps, FC } from "react";
import {
  fetchAddEditAccountsDialog,
  fetchedAddEditAccountsDialog,
} from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import type { AddEditAccountsDialogComponent } from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import { useLateComponent } from "~/hooks/useLateComponent";
import { notice } from "./EditAccount.styles";

type EditAccountProps = Pick<
  ComponentProps<AddEditAccountsDialogComponent>,
  "account" | "accountId" | "listPage" | "offersBuyToLet" | "partnerMode"
>;

/**
 * The Edit button of an account's own page and the form it opens. The form's file comes after the
 * page has drawn, so it stays out of the page's first load; a press before then opens it on arrival.
 */
export const EditAccount: FC<EditAccountProps> = (props) => {
  const [openRequestKey, setOpenRequestKey] = useState(0);
  const [notOpened, setNotOpened] = useState(false);
  const {
    Late: EditDialog,
    open,
    isSlow,
  } = useLateComponent(fetchedAddEditAccountsDialog, fetchAddEditAccountsDialog);
  const requestEdit = () => {
    setNotOpened(false);
    open(
      () => setOpenRequestKey((key) => key + 1),
      () => setNotOpened(true),
    );
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={requestEdit}>
        {ACCOUNT_FORM.edit}
      </Button>
      {notOpened ? (
        <div className={notice()}>
          <InlineAlert tone="danger">{ACCOUNTS.formNotOpened}</InlineAlert>
        </div>
      ) : null}
      {isSlow ? (
        <div className={notice()}>
          <InlineAlert tone="info">{ACCOUNTS.openingForm}</InlineAlert>
        </div>
      ) : null}
      {EditDialog && openRequestKey > 0 ? (
        <EditDialog {...props} isEditAccount openRequestKey={openRequestKey} showTrigger={false} />
      ) : null}
    </>
  );
};
