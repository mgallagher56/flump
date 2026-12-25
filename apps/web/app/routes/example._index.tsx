import { EXAMPLE_IDS, EXAMPLE_PICK } from "@flump/copy/example";
import type { ReactElement } from "react";
import { data, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { ExamplePick } from "~/features/example/components/ExamplePick/ExamplePick";
import { clearExampleCookie, exampleCookie } from "~/features/example/exampleCookie.server";
import { exampleReturnPath } from "~/features/example/examplePaths";
import { offeredExamples } from "~/features/example/exampleSession.server";
import { getAuthSession } from "~/utils/auth.server";
import { getMarketingUrl } from "~/utils/marketingUrl";

export const meta: MetaFunction = () => [{ title: `${EXAMPLE_PICK.title} | Flump` }];

const NO_STORE = { "Cache-Control": "no-store" };

/** The examples on offer, or a missing page. Somebody signed in has their own figures. */
async function offeredTo(args: LoaderFunctionArgs | ActionFunctionArgs) {
  const session = await getAuthSession(args, { ensureSignedIn: false });
  if (session.user) {
    throw redirect("/", { headers: NO_STORE });
  }
  const offered = await offeredExamples();
  if (offered.length === 0) {
    throw data(null, { status: 404 });
  }
  return offered;
}

export const loader = async (args: LoaderFunctionArgs) =>
  data({ offered: await offeredTo(args) }, { headers: NO_STORE });

/** Chooses an example, switches to another, or leaves. */
export const action = async (args: ActionFunctionArgs) => {
  const { request } = args;
  const form = await request.formData();
  if (form.has("leave")) {
    return redirect(getMarketingUrl(request.url), {
      headers: { "Set-Cookie": clearExampleCookie(request) },
    });
  }
  const offered = await offeredTo(args);
  const id = EXAMPLE_IDS.find((name) => name === form.get("example"));
  if (!id || !offered.includes(id)) {
    throw data(null, { status: 400 });
  }
  return redirect(exampleReturnPath(form.get("back")), {
    headers: { "Set-Cookie": exampleCookie(request, id) },
  });
};

export default function ExampleRoute(): ReactElement {
  return <ExamplePick {...useLoaderData<typeof loader>()} />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
