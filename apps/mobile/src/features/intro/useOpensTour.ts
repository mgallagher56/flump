import { isSetUpDue } from "@flump/api-contract";
import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import type { AppProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { tourDue } from "./introProfile";

/**
 * Takes someone who has never seen the tour from Home straight to set-up, as web does, once each
 * time the app starts: Back from it comes to Home, which then offers set-up. True until Home is in
 * front again, so it draws nothing while the tour is still sliding over it. Kept with the cached
 * answers, not in Home: app lock takes every page away and brings it back, and signing out drops
 * them.
 */
export function useOpensTour(profile: AppProfile | null | undefined, offline: boolean): boolean {
  const queryClient = useQueryClient();
  const [opened, setOpened] = useState(
    () => queryClient.getQueryData<boolean>(queryKeys.tourOpened()) === true,
  );
  const due = !opened && !offline && tourDue(profile) && isSetUpDue(profile);
  useFocusEffect(
    useCallback(() => {
      if (!due) {
        return;
      }
      if (queryClient.getQueryData<boolean>(queryKeys.tourOpened()) === true) {
        setOpened(true);
      } else {
        queryClient.setQueryDefaults(queryKeys.tourOpened(), { gcTime: Infinity });
        queryClient.setQueryData(queryKeys.tourOpened(), true);
        router.push("/onboarding");
      }
    }, [due, queryClient]),
  );
  return due;
}
