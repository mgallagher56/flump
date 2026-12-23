import { StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { navLabel } from "../buildNavManifest";

/**
 * The tag beside a place the person chose whose area is not open to them yet (rollout flags; owner
 * choice, 16 December 2026): in the side menu, the All features grid, the header's Accounts link and the
 * account menu. It sits inside the link, so the link's name says "Coming soon" too.
 */
const ComingSoonTag: FC = () => {
  const { t } = useTranslation();
  return <StatusBadge variant="neutral">{navLabel(t, "comingSoon")}</StatusBadge>;
};

export default ComingSoonTag;
