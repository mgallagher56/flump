import { VIEW_ACCESS_FORM } from "@flump/copy/viewAccess";
import type { ReactElement } from "react";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { data, useLoaderData } from "react-router";
import { GiveViewAccessPage } from "~/features/view-access/components/GiveViewAccessPage/GiveViewAccessPage";
import { useViewAccessDraft } from "~/features/view-access/useViewAccessDraft";
import { useViewAccessWrite, viewAccessBody } from "~/features/view-access/useViewAccessWrite";
import { VIEW_ACCESS_INTENT } from "~/features/view-access/viewAccess";
import {
  giveAction,
  previewAction,
  readViewAccess,
  unknownIntent,
  viewAccessEnds,
  viewAccessToken,
} from "~/features/view-access/viewAccess.server";
import { useHydrated } from "~/hooks/useHydrated";
import { useUserProfile } from "~/hooks/useUserProfile";
import { throwRouteError } from "~/services/route-error.server";

export const meta: MetaFunction = () => [{ title: `${VIEW_ACCESS_FORM.giveTitle} | Flump` }];

/** The tax years that have records, and the day each choice of end would be. */
export const loader = async (args: LoaderFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  try {
    const { taxYears } = await readViewAccess(accessToken, args.request.signal);
    return data({ taxYears, ends: viewAccessEnds() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    throwRouteError(error);
  }
};

export const action = async (args: ActionFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  const form = await args.request.formData();
  switch (form.get("intent")) {
    case VIEW_ACCESS_INTENT.preview:
      return previewAction(accessToken, form);
    case VIEW_ACCESS_INTENT.give:
      return giveAction(args.request, accessToken, form);
    default:
      return unknownIntent();
  }
};

/** Looking and giving change nothing this page reads. */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  formMethod,
  defaultShouldRevalidate,
}) => (formMethod === undefined ? defaultShouldRevalidate : false);

function GiveViewAccess(): ReactElement {
  const { taxYears, ends } = useLoaderData<typeof loader>();
  const { profile } = useUserProfile();
  const draft = useViewAccessDraft(null);
  const preview = useViewAccessWrite();
  const give = useViewAccessWrite();
  const given = give.answer?.done === "given" ? give.answer : null;
  return (
    <GiveViewAccessPage
      draft={draft}
      ends={ends}
      give={{ ...give, given }}
      onGive={({ kind, parts, taxYears: years, months, email }) =>
        give.send(
          viewAccessBody(VIEW_ACCESS_INTENT.give, { kind, parts, taxYears: years, months, email }),
        )
      }
      onPreview={(ticks) => preview.send(viewAccessBody(VIEW_ACCESS_INTENT.preview, { ...ticks }))}
      person={{ name: profile.firstName || null, currency: profile.currency }}
      preview={{
        ...preview,
        figures: preview.answer?.done === "preview" ? preview.answer.figures : null,
      }}
      taxYears={taxYears}
    />
  );
}

/** Drawn again once in the browser, which may hold the ticks kept over "Sign in again". */
export default function GiveViewAccessRoute(): ReactElement {
  return <GiveViewAccess key={useHydrated() ? "browser" : "server"} />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
