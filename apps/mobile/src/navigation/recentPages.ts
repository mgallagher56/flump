import { usePathname } from "expo-router";
import { useEffect } from "react";

const MOST_KEPT = 12;

let recent: ReadonlyArray<string> = [];

export const recentPages = (): ReadonlyArray<string> => recent;

export function useRememberPages(): void {
  const pathname = usePathname();
  useEffect(() => {
    recent = [pathname, ...recent.filter((path) => path !== pathname)].slice(0, MOST_KEPT);
  }, [pathname]);
  useEffect(
    () => () => {
      recent = [];
    },
    [],
  );
}
