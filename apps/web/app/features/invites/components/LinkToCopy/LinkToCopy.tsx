import { Button, controlProps, FormField, LiveRegion, TextInput } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { linkInput, linkNote, linkRow } from "./LinkToCopy.styles";

export interface LinkToCopyProps {
  label: string;
  link: string;
}

/** A private link in a field that cannot be typed in, with a button that copies it. */
export const LinkToCopy: FC<LinkToCopyProps> = ({ label, link }) => {
  const [copied, setCopied] = useState<{ link: string; ok: boolean } | null>(null);
  const copy = async () => {
    try {
      if (!navigator.clipboard) {
        throw new Error("no clipboard");
      }
      await navigator.clipboard.writeText(link);
      setCopied({ link, ok: true });
    } catch {
      setCopied({ link, ok: false });
    }
  };
  // Only about the link on screen: a new link starts with nothing said.
  const result = copied?.link === link ? copied : null;
  return (
    <>
      <FormField label={label}>
        {(field) => (
          <div className={linkRow()}>
            <TextInput
              {...controlProps(field)}
              className={linkInput()}
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button type="button" variant="primary" onClick={() => void copy()}>
              {result?.ok ? "Copied" : "Copy link"}
            </Button>
          </div>
        )}
      </FormField>
      {result?.ok === false ? (
        <p className={linkNote()}>
          We could not copy the link. Select it above and copy it yourself.
        </p>
      ) : null}
      <LiveRegion
        announceInitial
        debounceMs={0}
        message={result?.ok ? "Link copied" : ""}
        politeness="polite"
        visuallyHidden
      />
    </>
  );
};
