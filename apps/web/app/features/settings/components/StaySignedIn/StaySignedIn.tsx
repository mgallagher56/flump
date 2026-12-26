import { KEEP_SIGNED_IN, SIGN_OUT_EVERYWHERE } from "@flump/copy/signOut";
import { LogOut } from "@flump/icons/web";
import { Button, Card, Icon, Switch } from "@repo/ui";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { actionRow, actionWords, statusText } from "~/components/structure/sectionLayout.styles";
import { WEB_SESSION_PATH } from "~/features/auto-sign-out/signInLimits";
import { useRootData } from "~/hooks/useRootData";
import { clearUserStorage } from "~/utils/userStorage";
import { keepSetting } from "./StaySignedIn.styles";

const STATUS_ID = "keep-signed-in-status";
const POST = { method: "post", action: WEB_SESSION_PATH } as const;

const KeepSignedIn: FC<{ isKept: boolean }> = ({ isKept }) => {
  const fetcher = useFetcher<{ isKept?: boolean }>();
  const asked = fetcher.formData?.get("isKept");
  const isOn = asked === undefined || asked === null ? isKept : asked === "true";
  const isFailed =
    fetcher.state === "idle" && fetcher.data !== undefined && fetcher.data?.isKept === undefined;
  return (
    <Card grain="standard">
      <div className={keepSetting()}>
        <Switch
          aria-describedby={STATUS_ID}
          checked={isOn}
          data-testid="keep-signed-in-switch"
          hint={KEEP_SIGNED_IN.hint}
          id="keep-signed-in-switch"
          label={KEEP_SIGNED_IN.label}
          onChange={(event) =>
            void fetcher.submit({ intent: "keep", isKept: String(event.target.checked) }, POST)
          }
        />
        <p aria-live="polite" className={statusText()} id={STATUS_ID}>
          {isOn ? KEEP_SIGNED_IN.on : KEEP_SIGNED_IN.off}
        </p>
        {isFailed ? (
          <p className={statusText({ tone: "danger" })} role="alert">
            {KEEP_SIGNED_IN.failed}
          </p>
        ) : null}
      </div>
    </Card>
  );
};

const SignOutEverywhere: FC = () => {
  const fetcher = useFetcher<object>();
  const isPending = fetcher.state !== "idle";
  return (
    <Card grain="standard">
      <div className={actionRow()}>
        <p className={actionWords()}>{SIGN_OUT_EVERYWHERE.words}</p>
        <Button
          data-testid="sign-out-everywhere"
          id="sign-out-everywhere"
          pending={isPending}
          size="sm"
          type="button"
          variant="secondary"
          onClick={() => {
            clearUserStorage();
            void fetcher.submit({ intent: "everywhere" }, POST);
          }}
        >
          <Icon icon={LogOut} size="sm" stamp="small" />
          {SIGN_OUT_EVERYWHERE.button}
        </Button>
      </div>
      {!isPending && fetcher.data ? (
        <p className={statusText({ tone: "danger" })} role="alert">
          {SIGN_OUT_EVERYWHERE.failed}
        </p>
      ) : null}
    </Card>
  );
};

export const StaySignedIn: FC = () => {
  const signIn = useRootData()?.webSignIn;
  return (
    <>
      {signIn ? <KeepSignedIn isKept={signIn.isKept} /> : null}
      <SignOutEverywhere />
    </>
  );
};
