import type { SearchLinkProps } from "./SearchLink";

export const searchLinkStates = {
  Default: { label: "Search pages and help", onPress: () => {} },
} satisfies Record<string, SearchLinkProps>;
