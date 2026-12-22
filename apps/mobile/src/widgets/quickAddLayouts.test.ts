import { runInNewContext } from "node:vm";
import type { QuickActionKey } from "@flump/api-contract";
import { createWidget } from "expo-widgets";
import { quickAddWidget as androidWidget } from "./quickAddAndroid";
import { quickAddWidget as appleWidget } from "./quickAddApple";
import { quickAddProps } from "./quickAddContent";

/**
 * The layouts as the phone runs them (F4): the build turns each `"widget"` function into text, run
 * by an engine that has the `@expo/ui` parts and nothing else. A layout that reaches for a constant
 * or helper of its own file passes the type check and draws nothing on the phone; here it throws.
 */
jest.mock("expo-widgets", () => ({ createWidget: jest.fn(() => ({})) }));

const APPLE = [
  "HStack,Image,Link,Text,VStack,ZStack,accessibilityHidden,background,clipShape,containerBackground",
  "font,foregroundStyle,frame,lineLimit,minimumScaleFactor,multilineTextAlignment,widgetURL",
];
const ANDROID = [
  "Box,Column,Image,Row,Spacer,Text,background,cornerRadius,fillMaxSize,height,openURL,paddingAll",
  "size,width",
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

/** What the layout draws, as text: links, words and colours are read from it. */
function draw(
  platform: "apple" | "android",
  keys: ReadonlyArray<QuickActionKey>,
  environment: { colorScheme: "light" | "dark"; widgetFamily?: string },
): string {
  const [widget, names] = platform === "apple" ? [appleWidget, APPLE] : [androidWidget, ANDROID];
  const { calls, results } = jest.mocked(createWidget).mock;
  const made = calls[results.findIndex(({ value }) => value === widget)];
  const drawn: unknown = runInNewContext(`(${String(made?.[1])})(props, environment)`, {
    ...engine(names),
    props: quickAddProps(keys),
    environment,
  });
  return JSON.stringify(drawn);
}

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
