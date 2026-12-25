import type { ExampleId } from "@flump/copy/example";
import { examplesOffered } from "@flump/example/people";
import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useSession } from "../../auth/SessionProvider";
import { useApi } from "../../data/ApiProvider";
import { usePublicFeatures } from "../../data/publicFeatures";
import { ExamplePicker } from "../ExamplePicker/ExamplePicker";
import { ExampleShell } from "../ExampleShell/ExampleShell";

export interface ExampleGateProps {
  /** The signed-in app's pages, which an example fills in. */
  pages: ReactNode;
  /** The sign-in screen, given the way to look around while there is an example to offer. */
  signIn: (onLookAround: (() => void) | undefined) => ReactNode;
  onCreateAccount: () => void;
}

/**
 * The sign-in screen, or in its place "Pick an example" and then the app filled in with one. Only
 * drawn while nobody is signed in. Which examples there are depends on the areas open to everyone;
 * while those cannot be read none is offered, so nobody is shown an area that is still closed.
 */
export function ExampleGate(props: ExampleGateProps) {
  // A build with no address for Flump has no list of open areas to read.
  return useApi() ? <Examples {...props} /> : <>{props.signIn(undefined)}</>;
}

function Examples({ pages, signIn, onCreateAccount }: ExampleGateProps) {
  const app = useSession();
  const [view, setView] = useState<ExampleId | "picking" | null>(null);
  const open = usePublicFeatures(true).data;
  const offered = useMemo(
    () => (open?.includes("exampleView") ? examplesOffered(open) : []),
    [open],
  );
  const leave = useCallback(() => setView(null), []);
  const pick = useCallback(() => setView("picking"), []);
  const createAccount = useCallback(() => {
    setView(null);
    onCreateAccount();
  }, [onCreateAccount]);
  if (!app || !open || view === null || offered.length === 0) {
    return signIn(offered.length > 0 ? pick : undefined);
  }
  if (view === "picking") {
    return <ExamplePicker offered={offered} onPick={setView} onBack={leave} />;
  }
  return (
    <ExampleShell
      app={app}
      offered={offered}
      open={open}
      first={view}
      onCreateAccount={createAccount}
      onLeave={leave}
      onBack={pick}
    >
      {pages}
    </ExampleShell>
  );
}
