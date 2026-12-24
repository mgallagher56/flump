import { PROFILE } from "@flump/copy/settings";
import { netWorthBasisFromProfile } from "@flump/finance-engine/net-worth";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine/net-worth";
import type { AppProfile } from "../../data/profile";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import { Switch } from "../Switch/Switch";

export interface NetWorthSwitchesProps {
  profile: AppProfile;
  choices: NetWorthChoicesAvailable | null;
  saves: ProfileSaves;
}

export const netWorthChoicesOffered = (choices: NetWorthChoicesAvailable | null): boolean =>
  choices === null || choices.property || choices.studentLoan || choices.pension;

export function NetWorthSwitches({ profile, choices, saves }: NetWorthSwitchesProps) {
  const basis = netWorthBasisFromProfile(profile);
  const busy = saves.busy.has("netWorth");
  return (
    <>
      {(choices?.property ?? true) ? (
        <Switch
          label={PROFILE.countProperty}
          value={saves.pending.netWorthCountsProperty ?? basis.countProperty}
          busy={busy}
          disabled={saves.offline}
          testID="settings-counts-property"
          onValueChange={(on) => void saves.save("netWorth", { netWorthCountsProperty: on })}
        />
      ) : null}
      {(choices?.studentLoan ?? true) ? (
        <Switch
          label={PROFILE.countStudentLoan}
          value={saves.pending.netWorthCountsStudentLoan ?? basis.countStudentLoan}
          busy={busy}
          disabled={saves.offline}
          testID="settings-counts-student-loan"
          onValueChange={(on) => void saves.save("netWorth", { netWorthCountsStudentLoan: on })}
        />
      ) : null}
      {(choices?.pension ?? true) ? (
        <Switch
          label={PROFILE.countPension}
          value={saves.pending.netWorthCountsPension ?? basis.countPension}
          busy={busy}
          disabled={saves.offline}
          testID="settings-counts-pension"
          onValueChange={(on) => void saves.save("netWorth", { netWorthCountsPension: on })}
        />
      ) : null}
    </>
  );
}
