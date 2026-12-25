import { VIEWED } from "@flump/copy/viewAccess";
import { Button, HomeLogo, Text } from "@repo/ui";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { VIEW_LIST_PATH } from "../../viewAccess";
import { bar, barActions, brand } from "./ViewerBar.styles";

export interface ViewerBarProps {
  /** Leaves out the way to the list, on the list itself. */
  onList?: boolean;
  /** Prints the figures alone; absent where there are none. */
  onPrint?: () => void;
}

/** The viewer's own bar: they are looking at somebody else's figures, so the app's menus are not shown. */
export const ViewerBar: FC<ViewerBarProps> = ({ onList = false, onPrint }) => (
  <div className={bar()} data-testid="viewer-bar" id="viewer-bar">
    <div className={brand()}>
      <HomeLogo renderLink={renderHomeLogoLink} />
      <Text color="secondary">{VIEWED.viewOnly}</Text>
    </div>
    <div className={barActions()}>
      {onList ? null : (
        <Button asChild size="sm" variant="link">
          <Link to={VIEW_LIST_PATH}>{VIEWED.everyone}</Link>
        </Button>
      )}
      {onPrint ? (
        <Button onClick={onPrint} size="sm" variant="secondary">
          {VIEWED.print}
        </Button>
      ) : null}
      <Form action="/logout" method="post">
        <Button size="sm" type="submit" variant="secondary">
          {VIEWED.signOut}
        </Button>
      </Form>
    </div>
  </div>
);
