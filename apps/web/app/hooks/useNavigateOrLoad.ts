import { useNavigate } from "react-router";

/**
 * A navigate function that uses the router when there is one, and a plain page load when the
 * component renders outside a router (unit tests). The one place the settings pages catch a
 * missing router, so the hooks rule is set aside here only.
 */
export const useNavigateOrLoad = (): ((to: string) => void) => {
  try {
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- fallback when rendered outside Router in unit tests
    const routerNavigate = useNavigate();
    return (to: string) => {
      void routerNavigate(to);
    };
  } catch {
    return (to: string) => {
      if (typeof window !== "undefined") {
        window.location.href = to;
      }
    };
  }
};
