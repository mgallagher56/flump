import { usePathname } from "expo-router";
import { useEffect } from "react";
import { forgetPages, rememberPage } from "./recentPages";

export function useRememberPages(): void {
  const pathname = usePathname();
  useEffect(() => rememberPage(pathname), [pathname]);
  useEffect(() => forgetPages, []);
}
