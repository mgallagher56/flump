import { runInNewContext } from "node:vm";
import type { QuickActionKey } from "@flump/api-contract";
import { createWidget } from "expo-widgets";
import { DEFAULT_WIDGET_CHOICES, figureViews } from "./figureContent";
import type { WidgetGate } from "./figureContent";
import { FIGURES_RESTING } from "./figureResting";
import type { FigureWidget } from "./figureResting";
import { figureWidgets as androidFigures } from "./figureWidgetsAndroid";
import { figureWidgets as appleFigures } from "./figureWidgetsApple";
import { quickAddWidget as androidWidget } from "./quickAddAndroid";
import { quickAddWidget as appleWidget } from "./quickAddApple";
import { quickAddProps } from "./quickAddContent";

/**
 * The layouts as the phone runs them (F4): the build turns each `"widget"` function into text, run
 * by an engine that has the `@expo/ui` parts and nothing else. A layout that reaches for a constant
 * or helper of its own file passes the type check and draws nothing on the phone; here it throws.
 */
jest.mock("expo-widgets", () => ({ createWidget: jest.fn(() => ({})) }));
const { calls: callsAtLoad, results: widgetsMadeAtLoad } = jest.mocked(createWidget).mock;

const APPLE = [
  "HStack,Image,Link,ProgressView,Spacer,Text,VStack,ZStack,accessibilityHidden,background,clipShape",
  "containerBackground,font,foregroundStyle,frame,layoutPriority,lineLimit,minimumScaleFactor,monospacedDigit",
  "multilineTextAlignment,padding,privacySensitive,tint,widgetURL",
];
const ANDROID = [
  "Box,Column,Image,LinearProgressIndicator,Row,Spacer,Text,background,cornerRadius,fillMaxSize",
  "fillMaxWidth,height,openURL,padding,paddingAll,size,width",
];

const element = (type: string, props: object) => ({ type, ...props });

/** Every `@expo/ui` name as a stand-in: a part is its name, a modifier says what it was called with. */
function engine(names: ReadonlyArray<string>) {
  const parts = new Map<string, unknown>([
    ["_jsx", element],
    ["_jsxs", element],
  ]);
  for (const name of names.join(",").split(",")) {
    parts.set(name, /^[A-Z]/.test(name) ? name : (...args: Array<unknown>) => ({ [name]: args }));
  }
  return Object.fromEntries(parts);
}

type Platform = "apple" | "android";
interface Environment {
  colorScheme: "light" | "dark";
  widgetFamily?: string;
}

/** What a widget's layout draws, as text: links, words and colours are read from it. */
function run(platform: Platform, widget: object, props: object, environment: Environment): string {
  const made = callsAtLoad[widgetsMadeAtLoad.findIndex(({ value }) => value === widget)];
  const drawn: unknown = runInNewContext(`(${String(made?.[1])})(props, environment)`, {
    ...engine(platform === "apple" ? APPLE : ANDROID),
    props,
    environment,
  });
  return JSON.stringify(drawn);
}

const draw = (platform: Platform, keys: ReadonlyArray<QuickActionKey>, environment: Environment) =>
  run(
    platform,
    platform === "apple" ? appleWidget : androidWidget,
    quickAddProps(keys),
    environment,
  );

const FOUR: ReadonlyArray<QuickActionKey> = ["logWork", "addExpense", "checkIn", "addDebt"];
const SIZES = [
  ["apple", "systemMedium"],
  ["android", undefined],
] as const;

describe("the Quick add layouts, run as the phone runs them", () => {
  it.each(SIZES)("%s: a link and a label for each of four actions", (platform, widgetFamily) => {
    const drawn = draw(platform, FOUR, { colorScheme: "light", widgetFamily });
    for (const { label, url } of quickAddProps(FOUR).actions) {
      expect(drawn).toContain(JSON.stringify(label));
      expect(drawn).toContain(JSON.stringify(url));
    }
  });

  it("the small iPhone size opens the first action alone", () => {
    const drawn = draw("apple", FOUR, { colorScheme: "light", widgetFamily: "systemSmall" });
    expect(drawn).toContain('{"widgetURL":["flump://quick/logWork"]}');
    expect(drawn).not.toContain("flump://quick/addExpense");
  });

  it.each(SIZES)("%s: with no actions it only opens the app", (platform, widgetFamily) => {
    const drawn = draw(platform, [], { colorScheme: "light", widgetFamily });
    expect(drawn).toContain(quickAddProps([]).open);
    expect(drawn).toContain('"flump://"');
    expect(drawn).not.toContain("flump://quick");
  });

  it.each(SIZES)("%s: dark uses the dark colours alone", (platform, widgetFamily) => {
    const { light, dark } = quickAddProps([]);
    const drawn = draw(platform, FOUR, { colorScheme: "dark", widgetFamily });
    expect(drawn).toContain(dark.card);
    expect(drawn).not.toContain(light.card);
  });
});

const MONEY = {
  figures: {
    breathingRoom: { label: "Breathing room", value: "About 4.5 months" },
    netWorth: { label: "Net worth", value: "£40,000" },
    leftOver: "none",
    owed: "none",
  },
  goals: [{ id: "g1", name: "Lisbon", saved: "£3,200", target: "£5,000", percent: 64 }],
  timer: { time: "2:10 PM", day: "22 Dec", client: null },
  updated: { figures: "22 Dec", goals: "22 Dec", timer: "22 Dec" },
} as const;
const DAY = { nextCheckIn: "1 January", actions: ["logWork", "addExpense"] } as const;
const FAMILY: Readonly<Record<FigureWidget, string>> = {
  oneFigure: "systemSmall",
  workTimer: "systemSmall",
  savingsGoal: "systemMedium",
  overview: "systemLarge",
};

function drawFigure(platform: Platform, widget: FigureWidget, gate: WidgetGate): string {
  const view = figureViews(gate, DEFAULT_WIDGET_CHOICES, DAY, gate === "open" ? MONEY : null);
  return run(
    platform,
    (platform === "apple" ? appleFigures : androidFigures)[widget],
    { ...FIGURES_RESTING[widget], ...view[widget] },
    { colorScheme: "light", widgetFamily: platform === "apple" ? FAMILY[widget] : undefined },
  );
}

describe.each(["apple", "android"] as const)("the figure layouts on %s", (platform) => {
  it.each([
    ["oneFigure", ["Breathing room", "About 4.5 months", "Updated 22 Dec"]],
    ["workTimer", ["Since 2:10 PM", "Running from 22 Dec", "Stop"]],
    ["savingsGoal", ["Savings goal", "£3,200", "of £5,000", "Updated 22 Dec"]],
    ["overview", ["£40,000", "About 4.5 months", "Next check-in", "1 January", "Log work"]],
  ] as const)("%s says each of its words", (widget, words) => {
    const drawn = drawFigure(platform, widget, "open");
    for (const word of words) {
      expect(drawn).toContain(JSON.stringify(word));
    }
  });

  it("the goal's bar is drawn with a figure, and left out with none", () => {
    const bar = platform === "apple" ? "ProgressView" : "LinearProgressIndicator";
    expect(drawFigure(platform, "savingsGoal", "open")).toContain(bar);
    expect(drawFigure(platform, "savingsGoal", "hidden")).not.toContain(bar);
  });

  it.each(["oneFigure", "workTimer", "savingsGoal", "overview"] as const)(
    "%s says Hidden, or Off with the way to turn it on, and no figure",
    (widget) => {
      expect(drawFigure(platform, widget, "hidden")).toContain('"Hidden"');
      const off = drawFigure(platform, widget, "off");
      expect(off).toContain('"Off"');
      expect(off).toContain('"flump://settings/widgets"');
      expect(off).not.toMatch(/£|months/);
    },
  );
});

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** The words and bars a drawing leaves uncovered on a locked iPhone. */
function uncovered(drawn: unknown): Array<string> {
  if (!isObject(drawn)) {
    return [];
  }
  const { type, modifiers, children } = { type: "", modifiers: [], children: "", ...drawn };
  const words = type === "Text" ? [String(children)] : type === "ProgressView" ? ["bar"] : [];
  const covered = JSON.stringify(modifiers).includes('{"privacySensitive":[true]}');
  return [...(covered ? [] : words), ...Object.values(drawn).flatMap(uncovered)];
}

it.each([
  ["oneFigure", []],
  ["workTimer", ["Stop"]],
  ["savingsGoal", []],
  ["overview", ["Log work", "Add expense"]],
] as const)("a locked iPhone covers all of %s but its buttons", (widget, buttons) => {
  const open: unknown = JSON.parse(drawFigure("apple", widget, "open"));
  expect(uncovered(open)).toEqual(buttons);
  const hidden = drawFigure("apple", widget, "hidden");
  expect(hidden).not.toContain('{"privacySensitive":[true]}');
});

/** Every text size an Android layout asks for, as drawn at the phone's largest text. */
const drawnSizes = (drawn: string) =>
  [...drawn.matchAll(/"fontSize":([\d.]+)/g)].map(([, size]) => Number(size) * 2);

describe("Android at 200% text", () => {
  it("One figure keeps a long figure and its name inside the smallest size's lines", () => {
    const view = {
      title: "Breathing room",
      value: "About 3 years 4 months",
      foot: "Updated 23 Dec",
    };
    const props = { ...FIGURES_RESTING.oneFigure, ...view, textScale: 2 };
    const drawn = run("android", androidFigures.oneFigure, props, { colorScheme: "light" });
    expect(drawnSizes(drawn)).toEqual([19, 24, 19]);
  });

  it("the timer keeps its time, and its button apart on the lower edge; its name and note go", () => {
    const view = {
      value: "Since 2:27 AM",
      foot: "Grey & Young Joinery, from 22 Dec",
      button: "Stop",
    };
    const props = { ...FIGURES_RESTING.workTimer, ...view, textScale: 2 };
    const drawn = run("android", androidFigures.workTimer, props, { colorScheme: "light" });
    expect(drawn).toMatch(/"contentAlignment":"bottomCenter".*"Stop"/);
    expect(drawnSizes(drawn)).toEqual([21, 20]);
  });

  it("Overview keeps both figures, the buttons and the note, and leaves out the check-in", () => {
    const view = figureViews("open", DEFAULT_WIDGET_CHOICES, DAY, MONEY).overview;
    const props = { ...FIGURES_RESTING.overview, ...view, textScale: 2 };
    const drawn = run("android", androidFigures.overview, props, { colorScheme: "light" });
    for (const word of [
      "£40,000",
      "About 4.5 months",
      "Log work",
      "Add expense",
      "Updated 22 Dec",
    ]) {
      expect(drawn).toContain(JSON.stringify(word));
    }
    expect(drawn).not.toContain("Next check-in");
    expect(drawn).not.toContain('"Image"');
  });

  it.each([
    [["addExpense", "addAccount", "checkIn"], 80, 18.8],
    [FOUR, 60, 14.1],
  ] as const)("Quick add's labels stop where a word would break", (keys, column, size) => {
    const props = { ...quickAddProps(keys), textScale: 2 };
    const drawn = run("android", androidWidget, props, { colorScheme: "light" });
    expect(drawn).toContain(`{"width":[${column}]}`);
    expect(Math.max(...drawnSizes(drawn))).toBeCloseTo(size);
  });
});
