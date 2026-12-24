import { YEAR_PLAN } from "@flump/copy/yearPlan";
import { useRef, useState } from "react";
import { useUserProfile } from "~/hooks/useUserProfile";

export interface YearStart {
  /** 1 to 12, or null for the next 12 months. */
  month: number | null;
  onChange: (month: number | null) => void;
  error: string | null;
}

/** The month the person's year starts, saved on the profile so the phone starts there too. */
export function useYearStart(): YearStart {
  const { profile, updateProfile } = useUserProfile();
  const [saving, setSaving] = useState<{ month: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<{ month: number | null } | null>(null);

  const onChange = (month: number | null): void => {
    const choice = { month };
    latest.current = choice;
    setSaving(choice);
    setError(null);
    const settle = (message: string | null) => {
      if (latest.current === choice) {
        latest.current = null;
        setSaving(null);
        setError(message);
      }
    };
    updateProfile({ yearStartMonth: month }).then(
      () => settle(null),
      () => settle(YEAR_PLAN.saveFailed),
    );
  };

  return { month: saving ? saving.month : profile.yearStartMonth, onChange, error };
}
