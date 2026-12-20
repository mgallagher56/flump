import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, useActionData, useLoaderData, useNavigation } from "react-router";
import { UnsubscribeNotice } from "~/features/email/components/UnsubscribeNotice/UnsubscribeNotice";
import { unsubscribeFromReminders, unsubscribeToken } from "~/features/email/unsubscribe.server";
import type { UnsubscribeOutcome } from "~/features/email/unsubscribe.server";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";

// The page a check-in reminder email's "Stop these emails" link opens (E30 PR3). Public: no
// session, no account data, no figures. A GET only shows the button, so a link scanner opening the
// link changes nothing. A POST turns reminders off: the page's own form, or the RFC 8058 one-click
// POST (`List-Unsubscribe=One-Click`, token in the query) that a mail provider sends from the
// `List-Unsubscribe` header, which the CSRF check lets through for this path only
// (security/csrf.server.ts). No app navigation: the person may not be signed in.
export const handle = FOCUSED_SHELL_HANDLE;

export const loader = ({ request }: LoaderFunctionArgs) => {
  const token = unsubscribeToken(new URL(request.url), new FormData());
  return data({ token }, { headers: { "Cache-Control": "no-store" } });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData().catch(() => new FormData());
  const token = unsubscribeToken(new URL(request.url), form);
  const outcome: UnsubscribeOutcome =
    token === null ? "no-token" : await unsubscribeFromReminders(request, token);
  // 200 on success, as RFC 8058 asks; the backend says nothing about whether the token matched.
  return data(
    { outcome },
    { status: outcome === "done" ? 200 : outcome === "no-token" ? 400 : 503 },
  );
};

export const meta = () => [
  { title: "Stop check-in reminder emails | Flump" },
  { name: "robots", content: "noindex" },
];

const EmailUnsubscribeRoute = (): ReactElement => {
  const { token } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <UnsubscribeNotice
      outcome={result?.outcome ?? null}
      submitting={navigation.state === "submitting"}
      token={token}
    />
  );
};

export default EmailUnsubscribeRoute;
