import { EXAMPLE_SWITCH, EXAMPLE_WORDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { Button, Card, DataList, Heading, Icon, IconTile, Text, VisuallyHidden } from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { FC } from "react";
import type { ExampleShown } from "~/hooks/useExample";
import { EXAMPLE_VISUAL } from "../../exampleVisuals";
import { roomForSwitch, useShellRoom } from "../../hooks/useShellRoom";
import { switchDetails, switchHeading, switchLayer, switchTrack } from "./ExampleSwitch.styles";

export interface ExampleSwitchProps {
  offered: ReadonlyArray<ExampleId>;
  chosen: ExampleId;
  /** The chosen one's figures. */
  details: ExampleShown["details"];
  onPick: (id: ExampleId) => void;
  /** Starts with the details open (stories). */
  initiallyOpen?: boolean;
}

/**
 * The floating switch between examples (owner, 24 December 2026). Pressing the chosen one opens its
 * figures above it, and pressing it again, Escape or picking another closes them.
 */
export const ExampleSwitch: FC<ExampleSwitchProps> = ({
  offered,
  chosen,
  details,
  onPick,
  initiallyOpen = false,
}) => {
  const [open, setOpen] = useState(initiallyOpen);
  const chosenButton = useRef<HTMLButtonElement>(null);
  const detailsId = useId();
  const words = EXAMPLE_WORDS[chosen];
  const visual = EXAMPLE_VISUAL[chosen];
  return (
    <fieldset
      className={switchLayer()}
      data-testid="example-switch"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          chosenButton.current?.focus();
        }
      }}
    >
      <legend>
        <VisuallyHidden>{EXAMPLE_SWITCH.label}</VisuallyHidden>
      </legend>
      {open ? (
        <Card
          className={switchDetails()}
          elevation="floating"
          grain="none"
          id={detailsId}
          padding="md"
        >
          <div className={switchHeading()}>
            <IconTile icon={visual.icon} tone={visual.tone} />
            <div>
              <Heading as="h2" size="sm">
                {words.heading}
              </Heading>
              <Text color="secondary" textStyle="body.sm">
                {EXAMPLE_SWITCH.detailsNote}
              </Text>
            </div>
          </div>
          <DataList
            items={details.map(({ label, value }) => ({
              id: label,
              label,
              valueDisplay: value,
            }))}
            label={words.heading}
          />
        </Card>
      ) : null}
      <div className={switchTrack()} ref={useShellRoom<HTMLDivElement>(roomForSwitch)}>
        {offered.map((id) => {
          const isChosen = id === chosen;
          return (
            <Button
              aria-controls={isChosen && open ? detailsId : undefined}
              aria-current={isChosen ? "true" : undefined}
              aria-expanded={isChosen ? open : undefined}
              key={id}
              ref={isChosen ? chosenButton : undefined}
              size="sm"
              title={
                isChosen
                  ? open
                    ? EXAMPLE_SWITCH.hideDetails
                    : EXAMPLE_SWITCH.showDetails
                  : undefined
              }
              type="button"
              variant={isChosen ? "primary" : "ghost"}
              onClick={() => {
                setOpen(isChosen && !open);
                if (!isChosen) {
                  onPick(id);
                }
              }}
            >
              <Icon icon={EXAMPLE_VISUAL[id].icon} size="sm" />
              {EXAMPLE_WORDS[id].name}
              {isChosen ? <Icon icon={open ? ChevronDown : ChevronUp} size="sm" /> : null}
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
};
