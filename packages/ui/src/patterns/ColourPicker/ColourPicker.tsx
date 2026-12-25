import { ownColourValues, wheelColour } from "@flump/tokens/own-colour";
import type { OwnColourValues, WheelPoint } from "@flump/tokens/own-colour";
import { useId, useMemo } from "react";
import type { CSSProperties, FC, PointerEvent } from "react";
import {
  sliderFieldContainer,
  sliderFieldLabel,
  sliderInputTrack,
} from "../../primitives/SliderField/SliderField.styles";
import {
  colourPicker,
  colourPickerControls,
  colourPickerSample,
  colourPickerSamples,
  colourPickerSliders,
  colourWheel,
  colourWheelMark,
} from "./ColourPicker.styles";

export interface ColourPickerLabels {
  hue: string;
  strength: string;
  /** Names the two samples together. */
  sample: string;
  light: string;
  dark: string;
  button: string;
}

export interface ColourPickerProps {
  /** Where the mark sits on the wheel. */
  point: WheelPoint;
  /** The colour picked, "#rrggbb": the point's own, or a saved one that has not been moved. */
  colour: string;
  onChange: (next: WheelPoint) => void;
  labels: ColourPickerLabels;
  /** What a screen reader says for the hue, from 0 to 359. */
  hueText: (hue: number) => string;
}

/** A style that also sets CSS variables. */
type VariableStyle = CSSProperties & Record<`--${string}`, string>;

const NO_STRENGTH = wheelColour({ hue: 0, strength: 0 });

/** The colours all the way round, at one strength, as the stops of a CSS gradient. */
const roundAt = (strength: number): string =>
  Array.from({ length: 25 }, (_, at) => wheelColour({ hue: at * 15, strength })).join(", ");

/** The wheel as CSS, which a finger never scrolls the page from: every colour round it at full strength, fading to none in the middle. */
const wheelBackground = (): CSSProperties => ({
  touchAction: "none",
  backgroundImage: `radial-gradient(closest-side, ${NO_STRENGTH}, transparent), conic-gradient(${roundAt(1)})`,
});

/** The point of the wheel under a pointer: up is 0 degrees, and round to the right. */
function pointAt({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>): WheelPoint {
  const box = currentTarget.getBoundingClientRect();
  const x = (clientX - box.left) / (box.width / 2) - 1;
  const y = (clientY - box.top) / (box.height / 2) - 1;
  return {
    hue: Math.round((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360,
    strength: Math.min(1, Math.hypot(x, y)),
  };
}

const markStyle = ({ hue, strength }: WheelPoint, colour: string): CSSProperties => {
  const angle = (hue * Math.PI) / 180;
  return {
    left: `calc(${50 + 50 * strength * Math.sin(angle)}% - 14px)`,
    top: `calc(${50 - 50 * strength * Math.cos(angle)}% - 14px)`,
    backgroundColor: colour,
  };
};

/** The tokens a sample draws with, in the colour; the rest are the theme's own. */
const sampleTokens = {
  light: ({ light }: OwnColourValues): VariableStyle => ({
    "--colors-surface-canvas": light.canvas,
    "--colors-surface-hero": light.hero,
    "--colors-border-hero": light.hero,
    "--colors-text-on-hero": light.onHero,
    "--colors-border-strong": light.borderStrong,
    "--colors-primary": light.primary,
  }),
  dark: ({ dark }: OwnColourValues): VariableStyle => ({
    "--colors-surface-hero": dark.hero,
    "--colors-border-hero": dark.heroEdge,
    "--colors-primary": dark.primary,
  }),
};

interface WheelSliderProps {
  label: string;
  value: number;
  max: number;
  /** What a screen reader says for the value. */
  valueText: string;
  onChange: (value: number) => void;
  /** The colours along it, as a CSS image. */
  track: string;
}

/** One of the wheel's two directions, for a keyboard, a screen reader or an unsteady hand. */
const WheelSlider: FC<WheelSliderProps> = ({ label, value, max, valueText, onChange, track }) => {
  const id = useId();
  const colours: VariableStyle = { "--slider-track": track };
  return (
    <div className={sliderFieldContainer()}>
      <label className={sliderFieldLabel()} htmlFor={id}>
        {label}
      </label>
      <input
        aria-valuetext={valueText}
        className={sliderInputTrack()}
        id={id}
        max={max}
        min={0}
        onChange={(event) => onChange(Number(event.target.value))}
        style={colours}
        type="range"
        value={value}
      />
    </div>
  );
};

/**
 * Any colour: a wheel to press or drag on, the same two directions as sliders, and how the app looks
 * in it in light and dark.
 */
export const ColourPicker: FC<ColourPickerProps> = ({
  point,
  colour,
  onChange,
  labels,
  hueText,
}) => {
  const background = useMemo(() => wheelBackground(), []);
  const round = useMemo(() => roundAt(1), []);
  const values = useMemo(() => ownColourValues(colour), [colour]);
  const looks = colourPickerSample();
  const hue = Math.round(point.hue) % 360;
  const strength = Math.round(point.strength * 100);

  return (
    <div className={colourPicker()}>
      <div className={colourPickerControls()}>
        <div
          aria-hidden="true"
          className={colourWheel()}
          data-testid="colour-wheel"
          id="colour-wheel"
          onPointerDown={(event) => {
            if (event.button !== 0) {
              return;
            }
            event.currentTarget.setPointerCapture(event.pointerId);
            onChange(pointAt(event));
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              onChange(pointAt(event));
            }
          }}
          style={background}
        >
          <span className={colourWheelMark()} style={markStyle(point, colour)} />
        </div>
        <div className={colourPickerSliders()}>
          <WheelSlider
            label={labels.hue}
            max={359}
            onChange={(next) => onChange({ ...point, hue: next })}
            track={`linear-gradient(to right, ${round})`}
            value={hue}
            valueText={hueText(hue)}
          />
          <WheelSlider
            label={labels.strength}
            max={100}
            onChange={(next) => onChange({ ...point, strength: next / 100 })}
            track={`linear-gradient(to right, ${NO_STRENGTH}, ${wheelColour({ hue, strength: 1 })})`}
            value={strength}
            valueText={`${strength}%`}
          />
        </div>
      </div>
      <figure aria-label={labels.sample} className={colourPickerSamples()}>
        {(["light", "dark"] as const).map((theme) => (
          <div
            aria-hidden="true"
            className={looks.root}
            data-theme={theme}
            key={theme}
            style={sampleTokens[theme](values)}
          >
            <span className={looks.card}>{labels[theme]}</span>
            <span className={looks.button}>{labels.button}</span>
          </div>
        ))}
      </figure>
    </div>
  );
};
