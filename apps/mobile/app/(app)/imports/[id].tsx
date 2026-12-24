import { router, Stack, useLocalSearchParams } from "expo-router";
import { LIST } from "../../../src/copy/imports";
import { AreaGate } from "../../../src/navigation/areaGate";
import { useShell } from "../../../src/navigation/shell";
import { ImportReview } from "../../../src/screens/ImportReview/ImportReview";

const openImportsList = () => (router.canGoBack() ? router.back() : router.replace("/imports"));

/**
 * One import, also opened by `flump://imports/<id>`, as web's `/app/imports/<id>`. Back goes to the
 * list; a link that opened it cold has no list under it, so it opens the list in its place.
 */
export default function ImportReviewRoute() {
  const shell = useShell();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AreaGate pageKey="imports" stacked>
      <Stack.Screen options={{ title: LIST.title }} />
      <ImportReview
        id={id}
        offline={shell.offline}
        onRetry={shell.retry}
        onSignOut={shell.signOut}
        onOpenList={openImportsList}
        onOpenNext={(next) => router.replace(`/imports/${next}`)}
        onOpenHistory={() => router.push("/accounts/history")}
      />
    </AreaGate>
  );
}
