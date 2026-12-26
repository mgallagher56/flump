import { SIGN_IN_PROVIDER_NAMES } from "@flump/api-contract";
import { EXAMPLE_ENTRY } from "@flump/copy/example";
import { SIGNED_OUT_BECAUSE } from "@flump/copy/signOut";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import {
  data,
  redirect,
  redirectDocument,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { signInEndFrom } from "~/features/auto-sign-out/signInLimits";
import { EXAMPLE_PATH } from "~/features/example/examplePaths";
import { hasExamplesNow } from "~/features/example/exampleSession.server";
import { FOCUSED_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { HUMAN_CHECK_FIELD } from "~/features/sign-in/components/HumanCheck/HumanCheck";
import { SignInCard } from "~/features/sign-in/components/SignInCard/SignInCard";
import type { SignInIntent } from "~/features/sign-in/components/SignInCard/SignInCard";
import { returnPathOr, signInPathFor } from "~/features/sign-in/signIn";
import { checkCode, providerSignIn, sendCode } from "~/features/sign-in/signIn.server";
import { clearStep, readStep } from "~/features/sign-in/signInCookies.server";
import { isOwnSignInOn } from "~/features/sign-in/signInSwitch.server";
import { humanCheckContext } from "~/security/csp.server";
import { useMarketingOrigin } from "~/utils/legalLinks";

export const meta: MetaFunction = () => [{ title: "Sign in | Flump" }];

/** The page draws its own logo, and there is nowhere to go before signing in. */
export const handle = FOCUSED_SHELL_HANDLE;

const NO_STORE = { "Cache-Control": "no-store" };

function requireOn() {
  if (!isOwnSignInOn(process.env)) {
    throw data(null, { status: 404 });
  }
}

export const loader = async ({ request, url, context }: LoaderFunctionArgs) => {
  requireOn();
  const step = await readStep(request);
  const returnTo = returnPathOr(url.searchParams.get("returnTo") ?? step?.returnTo);
  const provider = SIGN_IN_PROVIDER_NAMES.find((name) => name === url.searchParams.get("with"));
  if (provider) {
    const to = await providerSignIn(request, provider, returnTo);
    return redirect(to.url, { headers: to.headers });
  }
  context.set(humanCheckContext, true);
  return data(
    {
      email: step?.email ?? null,
      // Only to tell one code from the next.
      sentAt: step?.expires ?? null,
      isSentAgain: step?.isSentAgain ?? false,
      returnTo,
      ended: signInEndFrom(url.searchParams.get("ended")),
      hasExamples: await hasExamplesNow(),
      siteKey: process.env.TURNSTILE_SITE_KEY ?? "",
    },
    { headers: NO_STORE },
  );
};

export const action = async ({ request }: ActionFunctionArgs) => {
  requireOn();
  const form = await request.formData();
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const returnTo = returnPathOr(text("returnTo"));
  if (text("intent") === "restart") {
    const here = redirect(signInPathFor(returnTo));
    here.headers.append("Set-Cookie", await clearStep(request));
    return here;
  }
  const isCheck = text("intent") === "check";
  const result = isCheck
    ? await checkCode(request, text("code"), returnTo)
    : await sendCode(request, {
        email: text("email"),
        humanCheck: text(HUMAN_CHECK_FIELD),
        returnTo,
      });
  if ("problem" in result) {
    return data({ problem: result.problem }, { status: 400, headers: NO_STORE });
  }
  // Signed in, the app starts in a new document, without this page's security policy.
  const next = (isCheck ? redirectDocument : redirect)(result.next, { headers: NO_STORE });
  for (const cookie of result.cookies) {
    next.headers.append("Set-Cookie", cookie);
  }
  return next;
};

const INTENTS: ReadonlyArray<SignInIntent> = ["send", "check", "restart"];

export default function SignInRoute() {
  const page = useLoaderData<typeof loader>();
  const reply = useActionData<typeof action>();
  const { formData } = useNavigation();
  const busy = INTENTS.find((intent) => intent === formData?.get("intent")) ?? null;
  const marketingOrigin = useMarketingOrigin();
  const { hasExamples, ended, ...card } = page;
  return (
    <SignInCard
      {...card}
      aside={hasExamples ? { label: EXAMPLE_ENTRY.button, href: EXAMPLE_PATH } : undefined}
      busy={busy}
      marketingOrigin={marketingOrigin}
      notice={ended ? SIGNED_OUT_BECAUSE[ended] : null}
      reply={reply}
    />
  );
}
