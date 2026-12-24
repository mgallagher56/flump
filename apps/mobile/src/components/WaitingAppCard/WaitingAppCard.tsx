import { CONNECTED_APPS, WAITING_APP } from "@flump/copy/connectAi";
import type { McpConnection } from "../../data/mcpConnections";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";

export interface WaitingAppCardProps {
  /** Null while the list loads. */
  apps: ReadonlyArray<Pick<McpConnection, "clientName" | "status">> | null;
  /** Opens Connect AI, where the app is approved. */
  onOpen: () => void;
}

/**
 * Home's notice while an AI app waits for approval (owner, 24 December 2026), as web's
 * `WaitingAppRow`. Nothing while no app waits, while the list loads, or when it could not be read.
 */
export function WaitingAppCard({ apps, onOpen }: WaitingAppCardProps) {
  const waiting = (apps ?? []).filter((app) => app.status === "pending");
  const [first] = waiting;
  if (!first) {
    return null;
  }
  return (
    <Card testID="waiting-app">
      <Text accessibilityRole="header" textStyle="heading.sm">
        {WAITING_APP.heading}
      </Text>
      <Text tabular color="secondary">
        {waiting.length === 1
          ? WAITING_APP.one(first.clientName ?? CONNECTED_APPS.unnamed)
          : WAITING_APP.many(waiting.length)}
      </Text>
      <Button label={WAITING_APP.action} testID="waiting-app-action" onPress={onOpen} />
    </Card>
  );
}
