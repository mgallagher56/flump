import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { Inbox } from "@flump/icons/web";
import type { FC } from "react";
import { IMPORTS_ROUTE } from "~/components/navigation/navConfig";
import { HomeNoticeRow } from "../HomeNoticeRow/HomeNoticeRow";

/** Home's sign that an AI app's import waits for review. Draws nothing when none does. */
export const WaitingImportsRow: FC<{ waiting: number }> = ({ waiting }) =>
  waiting > 0 ? (
    <HomeNoticeRow
      action={WAITING_IMPORTS.action(waiting)}
      heading={WAITING_IMPORTS.heading}
      icon={Inbox}
      id="imports-waiting"
      line={WAITING_IMPORTS.line(waiting)}
      to={IMPORTS_ROUTE}
    />
  ) : null;
