import type { FeatureKey } from "@flump/api-contract";
import type { LoaderFunctionArgs } from "react-router";
import { loadPublicFeatures } from "~/services/public-features.server";

interface PublicAreasData {
  areas: ReadonlyArray<FeatureKey>;
}

export const loader = async ({ request }: LoaderFunctionArgs): Promise<PublicAreasData> => ({
  areas: (await loadPublicFeatures(request.signal)) ?? [],
});
