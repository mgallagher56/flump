import { SPACES, spaceSwitchLabel } from "@flump/copy/spaces";
import { Briefcase, UserRound } from "@flump/icons/web";
import { FloatingPanel, focusWithoutJump, HomeLogo, Icon, IconTile, Tooltip } from "@repo/ui";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { useHydrated } from "~/hooks/useHydrated";
import { useSpaces } from "~/hooks/useSpaces";
import type { Spaces } from "~/hooks/useSpaces";
import { BUSINESS_ROUTE } from "../navConfig";
import { renderBusinessMarkLink, renderHomeLogoMarkLink } from "../renderHomeLogoLink";
import {
  logoBesideSwitch,
  optionHint,
  optionName,
  optionTick,
  optionWords,
  switchArrow,
  switchButton,
  switchIcon,
  switchName,
  switchNote,
  switchOption,
  switchPanel,
  switchRow,
  switchSpot,
} from "./SpaceSwitch.styles";

/**
 * Says whether the page is the person's own or their business's, and opens a list of the two
 * (owner, 24 December 2026). Each is a link to its Home.
 */
const Switch: FC<Spaces> = ({ inBusiness, businessName }) => {
  const [open, setOpen] = useState(false);
  const [named, setNamed] = useState(false);
  const name = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const hydrated = useHydrated();

  useEffect(() => {
    if (!open) {
      return;
    }
    // A press outside it, or the focus moving past it, closes the list.
    const onLeave = (event: Event) => {
      if (!(event.target instanceof Node) || !root.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      setOpen(false);
      if (trigger.current) {
        focusWithoutJump(trigger.current);
      }
    };
    document.addEventListener("pointerdown", onLeave);
    document.addEventListener("focusin", onLeave);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onLeave);
      document.removeEventListener("focusin", onLeave);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const business = businessName ?? SPACES.business;
  const options = [
    {
      to: "/",
      name: SPACES.personal,
      hint: SPACES.personalHint,
      icon: UserRound,
      current: !inBusiness,
    },
    {
      to: BUSINESS_ROUTE,
      name: business,
      hint: SPACES.businessHint,
      icon: Briefcase,
      current: inBusiness,
    },
  ];
  const space = inBusiness ? "business" : "personal";
  const here = inBusiness ? business : SPACES.personal;

  return (
    <div className={switchSpot()} ref={root}>
      {/* Only where the bar has no room for the word. */}
      <Tooltip
        label={here}
        open={named && !open}
        side="bottom"
        onOpenChange={(next) => setNamed(next && name.current?.offsetWidth === 0)}
      >
        <button
          aria-controls={open ? panelId : undefined}
          aria-disabled={hydrated ? undefined : true}
          aria-expanded={open}
          aria-label={spaceSwitchLabel(here)}
          className={switchButton()}
          data-testid="space-switch"
          id="space-switch"
          ref={trigger}
          type="button"
          onClick={() => {
            if (hydrated) {
              setOpen((value) => !value);
            }
          }}
        >
          <Icon
            className={switchIcon({ space })}
            icon={inBusiness ? Briefcase : UserRound}
            size="sm"
          />
          <span className={switchName({ space })} ref={name}>
            {here}
          </span>
          <Icon className={switchArrow()} icon={ChevronDown} size="sm" />
        </button>
      </Tooltip>
      <FloatingPanel className={switchPanel()} id={panelId} open={open} origin="topLeft">
        <ul aria-label={SPACES.title}>
          {options.map(({ to, name, hint, icon, current }) => (
            <li key={to}>
              <Link
                aria-current={current ? "true" : undefined}
                className={switchOption({ current })}
                to={to}
                onClick={() => setOpen(false)}
              >
                <IconTile icon={icon} size={40} tone="teal" />
                <span className={optionWords()}>
                  <span className={optionName()}>{name}</span>
                  <span className={optionHint()}>{hint}</span>
                </span>
                {current ? <Icon className={optionTick()} icon={Check} size="sm" /> : null}
              </Link>
            </li>
          ))}
        </ul>
        <p className={switchNote()}>{SPACES.apart}</p>
      </FloatingPanel>
    </div>
  );
};

/** The logo, then the switch. Nothing is drawn for a person with no business open to them. */
export const SpaceSwitch: FC = () => {
  const spaces = useSpaces();
  if (!spaces.canSwitch) {
    return null;
  }
  const { inBusiness } = spaces;
  return (
    <div className={switchRow()}>
      <span className={logoBesideSwitch({ space: inBusiness ? "business" : "personal" })}>
        <HomeLogo renderLink={inBusiness ? renderBusinessMarkLink : renderHomeLogoMarkLink} />
      </span>
      <Switch {...spaces} />
    </div>
  );
};
