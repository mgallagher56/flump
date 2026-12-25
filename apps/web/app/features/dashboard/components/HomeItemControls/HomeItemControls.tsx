import type { HomeAction } from "@flump/copy/homeActions";
import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { EyeOff, GripVertical, MoveHorizontal } from "@flump/icons/web";
import { Icon, IconButton, Menu } from "@repo/ui";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp } from "lucide-react";
import { useRef, useState } from "react";
import type { FC } from "react";
import { itemControls, itemHandle } from "./HomeItemControls.styles";

export interface HomeItemControlsProps {
  itemKey: string;
  /** What the card or chart is called. */
  name: string;
  /** Its place among those drawn, from 0. */
  place: number;
  count: number;
  /** The card is on the move, so its controls are put away. */
  isDragged?: boolean;
  isWide: boolean;
  /** A chart's width is one of the choices that come with Flump Plus. */
  canWiden: boolean;
  onAction: (action: HomeAction) => void;
}

const handleId = (itemKey: string): string => `home-move-${itemKey}`;

/**
 * What can be done to one card or chart while Home is being changed. The handle is dragged, or
 * pressed for a menu of the same moves, which a keyboard and a screen reader use.
 */
export const HomeItemControls: FC<HomeItemControlsProps> = ({
  itemKey,
  name,
  place,
  count,
  isDragged = false,
  isWide,
  canWiden,
  onAction,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  // Pressing anywhere closes an open menu, so the press on its own handle must not open it again.
  const wasOpen = useRef(false);
  const id = handleId(itemKey);
  const last = count - 1;
  const move = (to: number) => () => onAction({ type: "move", key: itemKey, to });
  const isFirst = place === 0;
  const isLast = place === last;
  return (
    <div className={itemControls({ isDragged })}>
      <Menu
        align="end"
        aria-label={HOME_ARRANGE.menu(name)}
        id={`${id}-menu`}
        items={[
          {
            id: `${id}-top`,
            label: HOME_ARRANGE.toTop,
            icon: ArrowUp,
            disabled: isFirst,
            onSelect: move(0),
          },
          {
            id: `${id}-earlier`,
            label: HOME_ARRANGE.earlier,
            icon: ChevronUp,
            disabled: isFirst,
            onSelect: move(place - 1),
          },
          {
            id: `${id}-later`,
            label: HOME_ARRANGE.later,
            icon: ChevronDown,
            disabled: isLast,
            onSelect: move(place + 1),
          },
          {
            id: `${id}-end`,
            label: HOME_ARRANGE.toEnd,
            icon: ArrowDown,
            disabled: isLast,
            onSelect: move(last),
          },
        ]}
        open={isOpen}
        trigger={
          <IconButton
            className={itemHandle()}
            data-home-handle=""
            data-testid={id}
            id={id}
            label={HOME_ARRANGE.handle(name)}
            size="sm"
            onClick={() => setIsOpen(!wasOpen.current)}
            // The menu waits for the press to end, because a press that moves is a drag.
            onPointerDown={(event) => {
              event.preventDefault();
              wasOpen.current = isOpen;
            }}
          >
            <Icon icon={GripVertical} size="sm" />
          </IconButton>
        }
        onOpenChange={setIsOpen}
      />
      {canWiden ? (
        <IconButton
          data-testid={`${id}-width`}
          id={`${id}-width`}
          label={isWide ? HOME_ARRANGE.narrower(name) : HOME_ARRANGE.wider(name)}
          size="sm"
          onClick={() => onAction({ type: "widen", key: itemKey, isWide: !isWide })}
        >
          <Icon icon={MoveHorizontal} size="sm" />
        </IconButton>
      ) : null}
      <IconButton
        data-testid={`${id}-take-off`}
        id={`${id}-take-off`}
        label={HOME_ARRANGE.takeOffNamed(name)}
        size="sm"
        onClick={() => onAction({ type: "takeOff", key: itemKey })}
      >
        <Icon icon={EyeOff} size="sm" />
      </IconButton>
    </div>
  );
};
