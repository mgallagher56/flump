import type { FeatureSwitchKey } from "@flump/api-contract";
import { SECTION_SWITCH_COPY } from "@flump/copy/intro";
import { WHAT_YOU_USE } from "@flump/copy/settings";
import { IconTile, StatusBadge, Switch } from "@repo/ui";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { sectionSwitchListRecipe } from "./SectionSwitchList.styles";

export interface SectionSwitchListProps<K extends FeatureSwitchKey = FeatureSwitchKey> {
  /** The switches to show, in order: those whose area is open (`openSettingsSwitches`). */
  switches: ReadonlyArray<K>;
  /** Whether each switch is on. */
  isOn: (key: K) => boolean;
  onChange: (key: K, on: boolean) => void;
  disabled?: boolean;
  /** Whether a switch is marked "New" (What you use). */
  isNew?: (key: K) => boolean;
  /** The line under a switch, in place of what its area does (set-up's last step). */
  hintFor?: (key: K) => string;
  /** What a switch just turned off says, under it (What you use). */
  noteFor?: (key: K) => string | undefined;
  /** Prefix for each switch's id (`<idPrefix>-<key>`), so the tour and Settings never clash. */
  idPrefix: string;
}

/**
 * The sections not everyone needs, each with its stamp, name and one line (SECTION_SWITCH_COPY):
 * set-up's last step and Settings' "What you use" show their switches through this list.
 */
export const SectionSwitchList = <K extends FeatureSwitchKey>({
  switches,
  isOn,
  onChange,
  disabled = false,
  isNew,
  hintFor,
  noteFor,
  idPrefix,
}: SectionSwitchListProps<K>) => {
  const classes = sectionSwitchListRecipe();
  return (
    <ul className={classes.list}>
      {switches.map((key) => {
        const copy = SECTION_SWITCH_COPY[key];
        const tile = SECTION_SWITCH_TILE[key];
        const id = `${idPrefix}-${key}`;
        const note = noteFor?.(key);
        return (
          <li className={classes.row} key={key}>
            <IconTile domain={tile.domain} icon={tile.icon} />
            <div className={classes.switch}>
              <Switch
                checked={isOn(key)}
                data-testid={id}
                disabled={disabled}
                hint={hintFor?.(key) ?? copy.description}
                id={id}
                label={
                  isNew?.(key) ? (
                    <span className={classes.newLabel}>
                      {copy.label} <StatusBadge>{WHAT_YOU_USE.new}</StatusBadge>
                    </span>
                  ) : (
                    copy.label
                  )
                }
                onChange={(event) => onChange(key, event.target.checked)}
              />
              {/* Always there, so a screen reader hears the words arrive. */}
              {noteFor ? (
                <output className={classes.noteRegion} htmlFor={id}>
                  {note ? <span className={classes.note}>{note}</span> : null}
                </output>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
};
