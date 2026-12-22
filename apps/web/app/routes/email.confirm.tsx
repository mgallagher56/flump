import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, useActionData, useLoaderData, useNavigation } from "react-router";
import { NewsConfirmNotice } from "~/features/email/components/NewsConfirmNotice/NewsConfirmNotice";
import { confirmNews, newsConfirmToken } from "~/features/email/newsConfirm.server";
import type { NewsConfirmOutcome } from "~/features/email/newsConfirm.server";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";

// The page the news confirm email's button opens. Public: no session and no account data. A GET
// only shows the button, so a link scanner opening the link adds nobody; the button's POST adds
// the address to the news and offers list. No app navigation: the person may have no account.
export const handle = FOCUSED_SHELL_HANDLE;

const HEADERS = { "Cache-Control": "no-store" } as const;
const STATUS: Record<NewsConfirmOutcome, number> = { done: 200, invalid: 400, failed: 503 };

export const loader = ({ url }: LoaderFunctionArgs) =>
  data({ token: newsConfirmToken(url.searchParams.get("token")) }, { headers: HEADERS });

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData().catch(() => new FormData());
  const token = newsConfirmToken(form.get("token"));
  const outcome = token === null ? "invalid" : await confirmNews(request, token);
  return data({ outcome }, { status: STATUS[outcome], headers: HEADERS });
};

export const meta = () => [
  { title: "Confirm your email address | Flump" },
  { name: "robots", content: "noindex" },
];

const EmailConfirmRoute = (): ReactElement => {
  const { token } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <NewsConfirmNotice
      outcome={result?.outcome ?? null}
      submitting={navigation.state === "submitting"}
      token={token}
    />
  );
};

export default EmailConfirmRoute;
