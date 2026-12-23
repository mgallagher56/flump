import { shownYourYearParts, withYourYearPart } from "@flump/api-contract";
import type { YourYearPart } from "@flump/api-contract";
import { YOUR_YEAR } from "@flump/copy/yourYear";
import { useRef, useState } from "react";
import { useUserProfile } from "~/hooks/useUserProfile";

export interface YourYearParts {
  /** The parts to show, in page order. */
  shown: ReadonlyArray<YourYearPart>;
  onChange: (part: YourYearPart, shown: boolean) => void;
  /** The last choice could not be saved, and was put back. */
  error: string | null;
}

/** Which parts of "Your year" show, saved on the profile so the phone shows the same ones. */
export function useYourYearParts(): YourYearParts {
  const { profile, updateProfile } = useUserProfile();
  // The choice being saved, so a box ticks at once; null shows what is saved.
  const [saving, setSaving] = useState<Array<YourYearPart> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<Array<YourYearPart> | null>(null);
  const hidden = saving ?? profile.yourYearHidden;

  const onChange = (part: YourYearPart, shown: boolean): void => {
    // From the choice before it, saved or not: two quick ticks both stick.
    const next = withYourYearPart(latest.current ?? profile.yourYearHidden, part, shown);
    latest.current = next;
    setSaving(next);
    setError(null);
    const settle = (message: string | null) => {
      // Only the last of several quick choices settles the boxes.
      if (latest.current === next) {
        latest.current = null;
        setSaving(null);
        setError(message);
      }
    };
    updateProfile({ yourYearHidden: next }).then(
      () => settle(null),
      () => settle(YOUR_YEAR.saveFailed),
    );
  };

  return { shown: shownYourYearParts(hidden), onChange, error };
}
