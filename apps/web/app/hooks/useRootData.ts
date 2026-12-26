import { createContext, useContext } from "react";
import { isRouteErrorResponse, useRouteLoaderData } from "react-router";
import type { WebSignInState } from "~/features/auto-sign-out/signInLimits";
import type { RolloutFeatures } from "~/utils/rollout";
import type { ExampleShown } from "./useExample";
import type { UserProfile } from "./useUserProfile";

/**
 * What the app chrome (header, menus, bottom bar, footer) reads from the root loader. The area gate
 * refuses a page before any loader runs, so its refusal carries the same data for the error page,
 * which would otherwise show a signed-in person a signed-out header. Personal: it goes only to the
 * person's own browser, and error reports leave it out (`captureClientError`).
 */
export interface ChromeRootData {
  user: unknown;
  userProfile: UserProfile | null;
  features: RolloutFeatures;
  isMobileClient: boolean;
  marketingUrl: string;
  /** How many imports wait for this person to review them. */
  waitingImports?: number;
  /** The name of the person's business: null when they have none, undefined when it is not known. */
  businessName?: string | null;
  /** The stylesheet of the colours people can pick; null or absent where they are not open. */
  appColoursHref?: string | null;
  /** The example somebody with no account is looking around with. */
  example?: ExampleShown | null;
  webSignIn?: WebSignInState;
}

/** The root data a refusal carried, provided by the root error boundary; null on every other page. */
export const RefusedRootDataContext = createContext<ChromeRootData | null>(null);

/** Only the area gate sets it, whole, so the user (null or not) tells it apart. */
function isChromeRootData(value: unknown): value is ChromeRootData {
  return typeof value === "object" && value !== null && "user" in value;
}

/** The root data carried by a thrown route error, or null when it carries none. */
export function refusedRootDataFrom(error: unknown): ChromeRootData | null {
  const payload: unknown = isRouteErrorResponse(error) ? error.data : undefined;
  const carried =
    typeof payload === "object" && payload !== null && "rootData" in payload
      ? payload.rootData
      : undefined;
  return isChromeRootData(carried) ? carried : null;
}

/**
 * The root loader's data from any route, by route id. On a page refused before the root loader
 * ran, the data its refusal carried; undefined when there is neither.
 */
export function useRootData(): Partial<ChromeRootData> | undefined {
  const refused = useContext(RefusedRootDataContext);
  const loaded: Partial<ChromeRootData> | undefined = useRouteLoaderData("root");
  return loaded ?? refused ?? undefined;
}
