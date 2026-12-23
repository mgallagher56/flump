import type { SignInProvider } from "@flump/api-contract";
import { PROVIDER_MARKS } from "@flump/tokens/provider-marks";
import type { FC } from "react";
import { providerMark } from "./ProviderMark.styles";

export interface ProviderMarkProps {
  provider: SignInProvider;
}

/** The company's own mark beside "Continue with ...", which names it, so the mark says nothing. */
export const ProviderMark: FC<ProviderMarkProps> = ({ provider }) => {
  const { viewBox, paths } = PROVIDER_MARKS[provider];
  return (
    <svg aria-hidden="true" className={providerMark()} viewBox={viewBox}>
      {paths.map(({ d, fill }) => (
        <path d={d} fill={fill ?? "currentColor"} key={d} />
      ))}
    </svg>
  );
};
