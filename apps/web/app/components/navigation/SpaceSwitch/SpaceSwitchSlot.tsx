import type { FC } from "react";
import { useLoadedCode } from "~/hooks/useLoadedCode";
import { loadedSpaceSwitch, loadSpaceSwitch } from "./spaceSwitchCode";

/** The start of the top bar for someone with a business: the logo and the switch. */
export const SpaceSwitchSlot: FC = () => {
  const { value: Switch } = useLoadedCode({ loaded: loadedSpaceSwitch, load: loadSpaceSwitch });
  return Switch ? (
    <div data-space-switch="">
      <Switch />
    </div>
  ) : (
    // Empty, and never compared with the server's page, so hydration leaves what it sent in place.
    <div dangerouslySetInnerHTML={{ __html: "" }} data-space-switch="" suppressHydrationWarning />
  );
};
