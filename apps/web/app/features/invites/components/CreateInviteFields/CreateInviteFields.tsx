import { Button, FormField, TextInput } from "@repo/ui";
import type { FC } from "react";
import { createInviteFields, createInviteLabel } from "./CreateInviteFields.styles";

export interface CreateInviteFieldsProps {
  /** Why the last link was not made. */
  error?: string;
  /** True while the link is being made. */
  pending: boolean;
}

/** What the owner fills in to make an invite link: an optional label, then the button. */
export const CreateInviteFields: FC<CreateInviteFieldsProps> = ({ error, pending }) => (
  <div className={createInviteFields()}>
    <FormField className={createInviteLabel()} error={error} label="Label" optional>
      {(field) => (
        <TextInput
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid || undefined}
          autoComplete="off"
          id={field.id}
          maxLength={60}
          name="label"
        />
      )}
    </FormField>
    <Button disabled={pending} type="submit" variant="primary">
      {pending ? "Creating…" : "Create invite link"}
    </Button>
  </div>
);
