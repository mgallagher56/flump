import { router, Stack } from "expo-router";
import { LIST } from "../../../src/copy/imports";
import { AreaGate } from "../../../src/navigation/areaGate";
import { useShell } from "../../../src/navigation/shell";
import { Imports } from "../../../src/screens/Imports/Imports";

/**
 * The imports an AI connection prepared, also opened by `flump://imports`, as web's `/app/imports`.
 * In Connect AI's rollout area, so a closed area says it is coming soon.
 */
export default function ImportsRoute() {
  const shell = useShell();
  return (
    <AreaGate pageKey="imports" stacked>
      <Stack.Screen options={{ title: LIST.title }} />
      <Imports
        offline={shell.offline}
        onRetry={shell.retry}
        onSignOut={shell.signOut}
        onOpenImport={(id) => router.push({ pathname: "/imports/[id]", params: { id } })}
      />
    </AreaGate>
  );
}
