import type { AiSetUpOfferProps } from "./AiSetUpOffer";

const shared = {
  saving: false,
  failed: false,
  onOpen: () => undefined,
  onNotNow: () => undefined,
};

export const aiSetUpOfferStates = {
  offered: shared,
  saving: { ...shared, saving: true },
  failed: { ...shared, failed: true },
} satisfies Record<string, AiSetUpOfferProps>;
