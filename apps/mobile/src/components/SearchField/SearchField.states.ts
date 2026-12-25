import type { SearchFieldProps } from "./SearchField";

const words = {
  label: "Search pages and help",
  clearLabel: "Clear search",
  onChangeText: () => {},
};

export const searchFieldStates = {
  Empty: { ...words, value: "" },
  Typed: { ...words, value: "rainy day" },
} satisfies Record<string, SearchFieldProps>;
