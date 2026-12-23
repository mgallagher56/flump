import type { SignInProvider } from "@flump/api-contract";
import { PROVIDER_MARKS } from "@flump/tokens/provider-marks";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { MARK_SIZE } from "./ProviderMark.styles";

export interface ProviderMarkProps {
  provider: SignInProvider;
}

/** The company's own mark beside "Continue with ...", which names it, so the mark says nothing. */
export function ProviderMark({ provider }: ProviderMarkProps) {
  const ink = useTheme().colors["text.primary"];
  const { viewBox, paths } = PROVIDER_MARKS[provider];
  return (
    <Svg
      accessibilityElementsHidden
      height={MARK_SIZE}
      importantForAccessibility="no-hide-descendants"
      testID={`provider-mark-${provider}`}
      viewBox={viewBox}
      width={MARK_SIZE}
    >
      {paths.map(({ d, fill }) => (
        <Path d={d} fill={fill ?? ink} key={d} />
      ))}
    </Svg>
  );
}
