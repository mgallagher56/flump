import type { LoaderFunctionArgs } from "react-router";
import { loadHomeExtraCards } from "~/features/dashboard/homeExtraCards.server";

// Resource route (no default export): the cards a person can add to Home, with their figures.
export const loader = (args: LoaderFunctionArgs) => loadHomeExtraCards(args);
