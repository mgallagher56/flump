import { EXAMPLE_SWITCH, EXAMPLE_WORDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { exampleDetails } from "@flump/example/details";
import { Button, Card, DataList, Heading, Icon, IconTile, Text } from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { FC } from "react";
import { EXAMPLE_VISUAL } from "../../exampleVisuals";
import { useShownHeight } from "../../hooks/useShownHeight";
import { switchDetails, switchHeading, switchLayer, switchTrack } from "./ExampleSwitch.styles";

export interface ExampleSwitchProps {
  offered: ReadonlyArray<ExampleId>;
  chosen: ExampleId;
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
  onPick,
  initiallyOpen = false,
}) => {
  const [open, setOpen] = useState(initiallyOpen);
  const chosenButton = useRef<HTMLButtonElement>(null);
  const detailsId = useId();
  const words = EXAMPLE_WORDS[chosen];
  const visual = EXAMPLE_VISUAL[chosen];
  return (
    <div
      className={switchLayer()}
      data-testid="example-switch"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled group of buttons, not a fieldset.
      role="group"
      aria-label={EXAMPLE_SWITCH.label}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          chosenButton.current?.focus();
        }
      }}
    >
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
            items={exampleDetails(chosen).map(({ label, value }) => ({
              id: label,
              label,
              valueDisplay: value,
            }))}
            label={words.heading}
          />
        </Card>
      ) : null}
      <div className={switchTrack()} ref={useShownHeight("--example-switch-height")}>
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
    </div>
  );
};
