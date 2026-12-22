import type { SettingsSwitchKey } from "@flump/api-contract";
import { SECTION_SWITCH_COPY } from "@flump/copy/intro";
import { IconTile, Switch } from "@repo/ui";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { sectionSwitchListRecipe } from "./SectionSwitchList.styles";

export interface SectionSwitchListProps<K extends SettingsSwitchKey = SettingsSwitchKey> {
  /** The switches to show, in order: those whose area is open (`openSectionSwitches`, `openSettingsSwitches`). */
  switches: ReadonlyArray<K>;
  /** Whether each switch is on. */
  isOn: (key: K) => boolean;
  onChange: (key: K, on: boolean) => void;
  disabled?: boolean;
  /** Prefix for each switch's id (`<idPrefix>-<key>`), so the tour and Settings never clash. */
  idPrefix: string;
}

/**
 * The sections not everyone needs, each with its stamp, name and one line (SECTION_SWITCH_COPY):
 * the intro's last screen and Settings' "Sections you use" show their switches through this list.
 */
export const SectionSwitchList = <K extends SettingsSwitchKey>({
  switches,
  isOn,
  onChange,
  disabled = false,
  idPrefix,
}: SectionSwitchListProps<K>) => {
  const classes = sectionSwitchListRecipe();
  return (
    <ul className={classes.list}>
      {switches.map((key) => {
        const copy = SECTION_SWITCH_COPY[key];
        const tile = SECTION_SWITCH_TILE[key];
        const id = `${idPrefix}-${key}`;
        return (
          <li className={classes.row} key={key}>
            <IconTile domain={tile.domain} icon={tile.icon} />
            <Switch
              checked={isOn(key)}
              className={classes.switch}
              data-testid={id}
              disabled={disabled}
              hint={copy.description}
              id={id}
              label={copy.label}
              onChange={(event) => onChange(key, event.target.checked)}
            />
          </li>
        );
      })}
    </ul>
  );
};
