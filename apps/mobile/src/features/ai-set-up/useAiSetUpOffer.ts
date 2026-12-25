import { isAiSetUpOpen } from "@flump/api-contract";
import { useEntitlements } from "../../data/entitlements";
import type { RolloutFeatures } from "../../data/features";
import { plusPurchases } from "../plus/plusPurchases";

export interface AiSetUpOfferRead {
  readonly open: boolean;
  readonly waiting: boolean;
}

export function useAiSetUpOffer(
  features: RolloutFeatures,
  { offline, wanted = true }: { offline: boolean; wanted?: boolean },
): AiSetUpOfferRead {
  const isOpen = wanted && isAiSetUpOpen(features);
  const sells = plusPurchases.isAvailable();
  const plan = useEntitlements({ enabled: isOpen && !sells && !offline });
  if (!isOpen) {
    return { open: false, waiting: false };
  }
  return sells
    ? { open: true, waiting: false }
    : { open: plan.data?.plus === true, waiting: !offline && plan.isPending };
}
