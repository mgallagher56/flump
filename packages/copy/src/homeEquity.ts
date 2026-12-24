/**
 * The name of the home equity figure: web's mortgage pages, account dialog and setup, and the
 * phone's. Its own small file, since web's account pages should not load a page's words for it.
 */
export const HOME_EQUITY = { label: "Your equity" } as const;

/** The bar on the Mortgage page that splits the home into what is owed and the equity. */
export const HOME_EQUITY_BAR = {
  title: "Your home and your mortgage",
  propertyTitle: "Your property and your mortgage",
  description: "What you owe on it, and what is yours",
  owed: "Owed on the mortgage",
} as const;

/** "Home value £240,000, as you last saved it". A joint home's is the user's share. */
export const homeEquityBarValue = (
  value: string,
  { isProperty, isShare }: { isProperty: boolean; isShare: boolean },
): string => {
  const name = isProperty ? "property value" : "home value";
  return isShare
    ? `Your share of the ${name}, ${value}, as you last saved it`
    : `${name.charAt(0).toUpperCase()}${name.slice(1)} ${value}, as you last saved it`;
};
