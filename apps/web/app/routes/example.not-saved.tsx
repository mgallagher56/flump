import { EXAMPLE_NOTICE } from "@flump/copy/example";
import { ButtonLink, PageBody, PageHeader } from "@repo/ui";
import type { ReactElement } from "react";
import { Link, redirect } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { EXAMPLE_PATH } from "~/features/example/examplePaths";
import { exampleShown } from "~/features/example/exampleSession.server";
import { noticeActions } from "~/features/example/noticePage.styles";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: `${EXAMPLE_NOTICE.title} | Flump` }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: false });
  return (await exampleShown(accessToken)) ? null : redirect(accessToken ? "/" : EXAMPLE_PATH);
};

/** In place of a page that is only a form or a setting, for somebody looking around. */
export default function ExampleNotSavedRoute(): ReactElement {
  return (
    <PageBody>
      <PageHeader description={EXAMPLE_NOTICE.message} title={EXAMPLE_NOTICE.title} />
      <div className={noticeActions()}>
        <ButtonLink asChild>
          <Link to="/signup">{EXAMPLE_NOTICE.createAccount}</Link>
        </ButtonLink>
        <ButtonLink asChild variant="ghost">
          <Link to="/">{EXAMPLE_NOTICE.keepLooking}</Link>
        </ButtonLink>
      </div>
    </PageBody>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
