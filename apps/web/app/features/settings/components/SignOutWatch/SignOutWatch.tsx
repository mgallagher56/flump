import type { FC } from "react";
import type { WebSignInState } from "~/features/auto-sign-out/signInLimits";
import { useSignInWatch } from "~/features/auto-sign-out/useSignInWatch";
import { reloadAfterConflict } from "~/services/conflict";
import { clearUserStorage } from "~/utils/userStorage";
import { SignOutWarning } from "../SignOutWarning/SignOutWarning";

const DOES = { onEnd: clearUserStorage, onNoLongerKept: reloadAfterConflict };

export interface SignOutWatchProps {
  signIn: WebSignInState;
}

export const SignOutWatch: FC<SignOutWatchProps> = ({ signIn }) => {
  const { warning, stay } = useSignInWatch(signIn, DOES);
  return warning ? <SignOutWarning kind={warning} onStay={stay} /> : null;
};
