import { ONBOARDING_APP } from "@flump/copy/onboarding";
import { router } from "expo-router";
import { useContext } from "react";
import type { ReactNode } from "react";
import type { Edge } from "react-native-safe-area-context";
import { Button } from "../../components/Button/Button";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { ShellContext } from "../../navigation/shell";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface NotSetUpProps {
  edges?: ReadonlyArray<Edge>;
  /** Below the button (Home's development links). */
  children?: ReactNode;
  after?: ReactNode;
}

/**
 * A person with no profile yet, or who has not finished setting up: as web, which sends them to
 * onboarding, the app opens its own setup (E12 S15). Never "could not load" or "out of step":
 * nothing went wrong. Setting up needs a connection, so offline the button waits and says so. Read
 * softly: tests render no shell.
 */
export function NotSetUp({ edges, children, after }: NotSetUpProps) {
  const offline = useContext(ShellContext)?.offline ?? false;
  return (
    <StatusMessage
      heading={CHECK_IN.notSetUpHeading}
      body={CHECK_IN.notSetUpBody}
      edges={edges}
      after={after}
    >
      <Button
        label={CHECK_IN.notSetUpAction}
        disabled={offline}
        testID="not-set-up-open"
        onPress={() => router.push("/onboarding")}
      />
      {offline ? <Text color="secondary">{ONBOARDING_APP.offline}</Text> : null}
      {children}
    </StatusMessage>
  );
}
