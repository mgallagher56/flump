import { legalPage } from "@flump/business-details/legal-pages";
import { CALCULATORS } from "@flump/copy/calculators";
import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import type { ReactElement } from "react";
import { BackHandler, Linking, View } from "react-native";
import { useSession } from "../auth/SessionProvider";
import { AppHeader } from "../components/AppHeader/AppHeader";
import { SIGN_IN_NOTICES } from "../copy/auth";
import { useFeaturesRead } from "../data/features";
import { useSplitLink } from "../data/sharedGroup";
import { deviceSplitLink } from "../device/splitLink";
import { SharedGroup } from "../screens/SharedGroup/SharedGroup";
import type { SharedGroupReader } from "../screens/SharedGroup/SharedGroup";
import { FILL } from "./sharedGroupPages.styles";
import { useShell } from "./shell";

type SignedOutSession = NonNullable<ReturnType<typeof useSession>>;

/** Where a share link opens. Never with the link's secret in it. */
const SHARED_GROUP_ROUTE = "/split";

const openPrivacy = (marketingOrigin: string) =>
  void Linking.openURL(`${marketingOrigin}${legalPage("privacy").path}#expense-groups`);

/** A shared group signed in, inside the shell and so behind the app lock. */
export function SharedGroupMemberPage() {
  const shell = useShell();
  const { features } = useFeaturesRead({ enabled: !shell.offline });
  return (
    <SharedGroup
      store={deviceSplitLink()}
      reader={{
        kind: "member",
        // Not known counts as closed: the page promises nothing the server may refuse.
        canJoin: features?.includes("splitCosts") ?? false,
        onJoined: (id) => router.replace({ pathname: "/split-costs/[id]", params: { id } }),
      }}
      onOpenPrivacy={() => openPrivacy(shell.marketingOrigin)}
      wayOut={{
        label: SPLIT_COSTS_PAGE.back,
        onPress: () => router.replace("/split-costs"),
      }}
    />
  );
}

/** How the gate opens sign-in: Flump's own screen while the server has it on, or the browser. */
interface SignInWay {
  /** It is finding out which. */
  isAsking: boolean;
  signIn: (otherwise: "sign-in" | "sign-up") => void;
}
export type SharedGroupPage = (way: SignInWay) => ReactElement;

function guestReader({ state }: SignedOutSession, way: SignInWay): SharedGroupReader {
  const notice = state.status === "signedOut" ? state.notice : null;
  return {
    kind: "guest",
    pending: state.status === "signingIn" || way.isAsking,
    error: notice === null ? null : SIGN_IN_NOTICES[notice],
    onCreateAccount: () => way.signIn("sign-up"),
    onSignIn: () => way.signIn("sign-in"),
    onOpenCalculators: () => router.push("/tools"),
  };
}

const toSignIn = () => router.replace("/");

/** The same group with nobody signed in. Back goes to the sign-in screen. */
function SharedGroupGuestPage({ app, way }: { app: SignedOutSession; way: SignInWay }) {
  // No stack is under this page, so Android's own Back would close the app.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      toSignIn();
      return true;
    });
    return () => back.remove();
  }, []);
  return (
    <View style={FILL.page}>
      <AppHeader title={SPLIT_COSTS_PAGE.title} onBack={toSignIn} orbArea="budget" />
      <SharedGroup
        store={deviceSplitLink()}
        reader={guestReader(app, way)}
        onOpenPrivacy={() => openPrivacy(app.marketingOrigin)}
        wayOut={{ label: CALCULATORS.goToSignIn, onPress: toSignIn }}
      />
    </View>
  );
}

/** What `SessionGate` can show of a shared group while nobody is signed in. */
export interface SharedGroupWithoutAccount {
  /** The group, in place of the sign-in screen: only at its own address, once a link was opened. */
  page: SharedGroupPage | null;
  /** Opens it from the sign-in screen, while a link is held. */
  onOpen: (() => void) | undefined;
}

/** Opens the shared group again from another page, or undefined while no link is held. */
export function useOpenSharedGroup(): (() => void) | undefined {
  const { link } = useSplitLink(deviceSplitLink());
  return link === null ? undefined : () => router.push(SHARED_GROUP_ROUTE);
}

export function useSharedGroupWithoutAccount(): SharedGroupWithoutAccount {
  const app = useSession();
  const pathname = usePathname();
  const { link, gone } = useSplitLink(deviceSplitLink());
  const here = pathname === SHARED_GROUP_ROUTE && (link !== null || gone);
  return {
    page: here && app ? (way) => <SharedGroupGuestPage app={app} way={way} /> : null,
    onOpen: link === null ? undefined : () => router.replace(SHARED_GROUP_ROUTE),
  };
}
