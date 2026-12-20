import type { NetWorthChoicesAvailable } from "@flump/finance-engine";
import { Pencil } from "@flump/icons/web";
import { Dialog, Icon, IconButton, infoTipTriggerRecipe } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { NetWorthBasisLine } from "~/features/accounts/components/NetWorthBasisLine/NetWorthBasisLine";
import {
  NET_WORTH_CHOICES_TITLE,
  NetWorthChoices,
} from "~/features/settings/components/NetWorthChoices/NetWorthChoices";
import type { NetWorthChoicesProps } from "~/features/settings/components/NetWorthChoices/NetWorthChoices";
import { editBody } from "./NetWorthEditButton.styles";

/** The pencil button's name, the words of the "Change what counts" link it replaces. */
const NET_WORTH_EDIT_LABEL = "Change what counts";

export interface NetWorthEditButtonProps {
  /** The saved choices (the profile's basis). */
  countProperty: boolean;
  countStudentLoan: boolean;
  countPension: boolean;
  /**
   * Which choices apply to the user's accounts (`netWorthChoicesAvailable`). Null when the accounts
   * could not be read: every choice is then offered, as Settings does.
   */
  choices: NetWorthChoicesAvailable | null;
  /** True when the home's value is not counted yet: the dialog then offers to add an estimate. */
  homeValueMissing?: boolean;
  /** Saves one change; the page's figures reload before it resolves. */
  onSave: NetWorthChoicesProps["onSave"];
}

/** True when at least one net worth choice applies, so the button has something to offer. */
export const netWorthEditOffered = (choices: NetWorthChoicesAvailable | null): boolean =>
  choices === null || choices.property || choices.studentLoan || choices.pension;

/**
 * Home's net worth edit button (owner, 20 December 2026, H6): a pencil in the hero's corner that
 * opens the same net worth choices as Settings, saved in place, so the figure changes without
 * leaving the page. One control (`NetWorthChoices`), two frames.
 */
export const NetWorthEditButton: FC<NetWorthEditButtonProps> = ({
  countProperty,
  countStudentLoan,
  countPension,
  choices,
  homeValueMissing = false,
  onSave,
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        aria-haspopup="dialog"
        className={infoTipTriggerRecipe()}
        data-testid="home-net-worth-edit"
        id="home-net-worth-edit"
        label={NET_WORTH_EDIT_LABEL}
        onClick={() => setOpen(true)}
        size="sm"
        tooltip={NET_WORTH_EDIT_LABEL}
        variant="ghost"
      >
        <Icon icon={Pencil} size="sm" />
      </IconButton>
      <Dialog
        id="home-net-worth-edit-dialog"
        onOpenChange={setOpen}
        open={open}
        returnFocusTo={() => document.getElementById("home-net-worth-edit")}
        size="md"
        title={NET_WORTH_CHOICES_TITLE}
      >
        <div className={editBody()}>
          <NetWorthChoices
            countPension={countPension}
            countProperty={countProperty}
            countStudentLoan={countStudentLoan}
            frame="bare"
            onSave={onSave}
            showPension={choices?.pension ?? true}
            showProperty={choices?.property ?? true}
            showStudentLoan={choices?.studentLoan ?? true}
          />
          {homeValueMissing ? (
            <NetWorthBasisLine id="home-net-worth-home-value" leftOut={["homeValueMissing"]} />
          ) : null}
        </div>
      </Dialog>
    </>
  );
};
