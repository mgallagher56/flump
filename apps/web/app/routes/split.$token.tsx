import type { MetaFunction } from "react-router";
import { openSplitLink } from "~/features/split-costs/split-link.server";

// The secret is in this address: nothing here renders, and the title stays generic.
export const meta: MetaFunction = () => [
  { title: "Flump" },
  { name: "robots", content: "noindex" },
];

export const loader = openSplitLink;

export default function SplitLinkRoute() {
  return null;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
