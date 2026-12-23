import type { ReactElement } from "react";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  ShouldRevalidateFunction,
} from "react-router";
import { data, useActionData, useLoaderData, useNavigation } from "react-router";
import { NewsSignUpForm } from "~/features/email/components/NewsSignUpForm/NewsSignUpForm";
import { requestNewsLink } from "~/features/email/newsSignUp.server";
import type { NewsSignUpOutcome } from "~/features/email/newsSignUp.server";
import { isNewsListOpen } from "~/features/email/publicNews.server";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { legalHref } from "~/utils/legalLinks";
import { getMarketingUrl } from "~/utils/marketingUrl";

// The page the marketing site's "News by email" link opens. Public: no session and no account
// data. The form lives here and not on the site, so its POST is same-origin and passes the CSRF
// check like any other. No app navigation: the person may have no account.
export const handle = FOCUSED_SHELL_HANDLE;

const HEADERS = { "Cache-Control": "no-store" } as const;
const STATUS: Record<NewsSignUpOutcome, number> = { sent: 200, invalid: 400, failed: 503 };

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (!(await isNewsListOpen(request))) {
    throw new Response("Not Found", { status: 404, statusText: "Not Found" });
  }
  return data(
    { privacyUrl: legalHref("privacy", getMarketingUrl(request.url)) },
    { headers: HEADERS },
  );
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData().catch(() => new FormData());
  const outcome = await requestNewsLink(request, form);
  return data({ outcome }, { status: STATUS[outcome], headers: HEADERS });
};

/** The page's own answer needs no second look at the switch, which could fail and hide it. */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  formMethod,
  defaultShouldRevalidate,
}) => !formMethod && defaultShouldRevalidate;

export const meta = () => [
  { title: "News by email | Flump" },
  { name: "robots", content: "noindex" },
];

const EmailNewsRoute = (): ReactElement => {
  const { privacyUrl } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <NewsSignUpForm
      privacyUrl={privacyUrl}
      result={result ?? null}
      submitting={navigation.state === "submitting"}
    />
  );
};

export default EmailNewsRoute;
