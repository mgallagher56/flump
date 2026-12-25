import type { FC, ReactNode } from "react";
import { Form } from "react-router";
import { EXAMPLE_PATH } from "../../examplePaths";

/** The way out of an example, where the signed-in app has Sign out. The caller draws the button. */
export const LeaveExample: FC<{ className?: string; children: ReactNode }> = ({
  className,
  children,
}) => (
  <Form action={`${EXAMPLE_PATH}?index`} className={className} method="post">
    <input name="leave" type="hidden" value="1" />
    {children}
  </Form>
);
