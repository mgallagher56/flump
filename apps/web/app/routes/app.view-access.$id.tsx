import { VIEW_ACCESS_FORM } from "@flump/copy/viewAccess";
import type { ReactElement } from "react";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { data, redirect, useLoaderData } from "react-router";
import { ChangeViewAccessPage } from "~/features/view-access/components/ChangeViewAccessPage/ChangeViewAccessPage";
import { useViewAccessDraft } from "~/features/view-access/useViewAccessDraft";
import { useViewAccessWrite, viewAccessBody } from "~/features/view-access/useViewAccessWrite";
import { VIEW_ACCESS_INTENT, VIEW_ACCESS_SETTINGS_PATH } from "~/features/view-access/viewAccess";
import {
  previewAction,
  readViewAccess,
  saveAction,
  stopAction,
  unknownIntent,
  viewAccessEnds,
  viewAccessGiver,
  viewAccessToken,
} from "~/features/view-access/viewAccess.server";
import { keepViewAccessDraft } from "~/features/view-access/viewAccessDraft";
import { useHydrated } from "~/hooks/useHydrated";
import { useUserProfile } from "~/hooks/useUserProfile";
import { throwRouteError } from "~/services/route-error.server";

export const meta: MetaFunction = () => [{ title: `${VIEW_ACCESS_FORM.changeTitle} | Flump` }];

/** One access of the person's own. One that is not there any more goes back to the list. */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken, personMark } = await viewAccessGiver(args);
  try {
    const { items, taxYears } = await readViewAccess(accessToken, args.request.signal);
    const access = items.find(({ id }) => id === args.params.id);
    if (!access) {
      throw redirect(VIEW_ACCESS_SETTINGS_PATH);
    }
    return data(
      { access, taxYears, ends: viewAccessEnds(), personMark },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    throwRouteError(error);
  }
};

export const action = async (args: ActionFunctionArgs) => {
  const accessToken = await viewAccessToken(args);
  const id = args.params.id ?? "";
  const form = await args.request.formData();
  switch (form.get("intent")) {
    case VIEW_ACCESS_INTENT.preview:
      return previewAction(accessToken, form);
    case VIEW_ACCESS_INTENT.save:
      return saveAction(accessToken, id, form);
    case VIEW_ACCESS_INTENT.stop:
      return stopAction(accessToken, id);
    default:
      return unknownIntent();
  }
};

/** The page says what was done from the access as it was, which a new read may no longer have. */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  formMethod,
  defaultShouldRevalidate,
}) => (formMethod === undefined ? defaultShouldRevalidate : false);

function ChangeViewAccess(): ReactElement {
  const { access, taxYears, ends, personMark } = useLoaderData<typeof loader>();
  const { profile } = useUserProfile();
  const draft = useViewAccessDraft({ personMark, accessId: access.id });
  const preview = useViewAccessWrite();
  const save = useViewAccessWrite();
  const stop = useViewAccessWrite();
  return (
    <ChangeViewAccessPage
      access={access}
      draft={draft}
      ends={ends}
      onPreview={(ticks) => preview.send(viewAccessBody(VIEW_ACCESS_INTENT.preview, { ...ticks }))}
      onSave={({ add, remove, months }) =>
        save.send(
          viewAccessBody(VIEW_ACCESS_INTENT.save, {
            addParts: add.parts,
            addTaxYears: add.taxYears,
            removeParts: remove.parts,
            removeTaxYears: remove.taxYears,
            months,
          }),
        )
      }
      onSignInAgain={(kept) => keepViewAccessDraft(kept, personMark)}
      onStop={() => stop.send(viewAccessBody(VIEW_ACCESS_INTENT.stop, {}))}
      person={{ name: profile.firstName || null, currency: profile.currency }}
      preview={{
        ...preview,
        shown: preview.answer?.done === "preview" ? preview.answer : null,
      }}
      save={{ ...save, saved: save.answer !== null }}
      stop={{ ...stop, stopped: stop.answer !== null }}
      taxYears={taxYears}
    />
  );
}

/** Drawn again once in the browser, which may hold the ticks kept over "Sign in again". */
export default function ChangeViewAccessRoute(): ReactElement {
  return <ChangeViewAccess key={useHydrated() ? "browser" : "server"} />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
