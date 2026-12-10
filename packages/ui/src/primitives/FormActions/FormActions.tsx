import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { formActionsRecipe } from "./FormActions.styles";

export interface FormActionsProps {
  /** The main actions in reading order, primary last (for example Cancel, then Save changes). */
  children: ReactNode;
  /**
   * An action kept apart from the main group, such as a `dangerSubtle` "Delete pot". It sits at
   * the start of the row from `sm` and at the foot of the stack on a phone.
   */
  leading?: ReactNode;
  className?: string;
}

/**
 * The action row that ends a form or dialog, with the same spacing everywhere (Dialog's `footer`
 * uses it too). Put it inside the form so a submit button needs no `form` attribute.
 */
export const FormActions: FC<FormActionsProps> = ({ children, leading, className }) => {
  const classes = formActionsRecipe();
  return (
    <div className={cx(classes.root, className)} data-form-actions="">
      {leading ? (
        <div className={classes.leading} data-form-actions-leading="">
          {leading}
        </div>
      ) : null}
      <div className={classes.main} data-form-actions-main="">
        {children}
      </div>
    </div>
  );
};

export default FormActions;
