import postcss from "postcss";
import { describe, expect, test } from "vite-plus/test";
import { shortClassName } from "./shortClassName";
import { shortSelectors, withShortNames } from "./shortClassNames";

const inBuild = (css: string) => postcss([shortSelectors()]).process(css, { from: undefined }).css;

describe("short class names in the web app's build", () => {
  test("keeps a name of under 20 characters, and gives a longer one six letters", () => {
    expect(shortClassName("textStyle_body.mdxx")).toBe("textStyle_body.mdxx");
    expect(shortClassName("textStyle_body.mdxxx")).toMatch(/^[a-z]{6}$/);
  });

  test("gives the stylesheet the names css() gives, however they are escaped", () => {
    expect(
      inBuild(
        String.raw`@layer utilities{.\32 xl\:grid-tc_repeat\(3\,_minmax\(0\,_1fr\)\){a:b}@media print{.d_flex,.\[\&_\>_button\]\:min-h_touch\!:hover{a:b}}}`,
      ),
    ).toBe(
      String.raw`@layer utilities{.${shortClassName("2xl:grid-tc_repeat(3,_minmax(0,_1fr))")}{a:b}@media print{.d_flex,.${shortClassName("[&_>_button]:min-h_touch")}\!:hover{a:b}}}`,
    );
  });

  test("reaches the text styles, which Panda puts in a layer of their own inside the utilities", () => {
    expect(
      inBuild(String.raw`@layer utilities{@layer compositions{.md\:textStyle_heading\.lg{a:b}}}`),
    ).toBe(
      `@layer utilities{@layer compositions{.${shortClassName("md:textStyle_heading.lg")}{a:b}}}`,
    );
  });

  test("leaves the classes of other layers and libraries alone", () => {
    const css =
      ".recharts-cartesian-axis-tick-value{a:b}@layer base{.a_very_long_class_name_here{a:b}}";
    expect(inBuild(css)).toBe(css);
  });

  test("leaves a library's class alone inside a style that reaches it", () => {
    const own = "[&_.recharts-cartesian-axis-tick-value]:fill_text.secondary";
    expect(
      inBuild(
        String.raw`@layer utilities{.\[\&_\.recharts-cartesian-axis-tick-value\]\:fill_text\.secondary .recharts-cartesian-axis-tick-value{a:b}}`,
      ),
    ).toBe(`@layer utilities{.${shortClassName(own)} .recharts-cartesian-axis-tick-value{a:b}}`);
    expect(shortClassName("recharts-cartesian-axis-tick-value")).toBe(
      "recharts-cartesian-axis-tick-value",
    );
  });

  test("stops the build when it cannot tell which class of a selector is Panda's", () => {
    expect(() =>
      inBuild("@layer utilities{.padding-inline-start_4 .recharts-zIndex-layer_-100{a:b}}"),
    ).toThrow("which is Panda's");
  });

  test("stops the build when two names would share a short one", () => {
    const seen = new Map<string, string>();
    let pair: [string, string] | undefined;
    for (let i = 0; !pair; i++) {
      const name = `grid-template-columns_${i}`;
      const other = seen.get(shortClassName(name));
      pair = other === undefined ? undefined : [other, name];
      seen.set(shortClassName(name), name);
    }
    expect(() => inBuild(`@layer utilities{.${pair[0]}{a:b}.${pair[1]}{a:c}}`)).toThrow(
      "get the same short class name",
    );
  });

  test("switches Panda's css() over, and stops the build if Panda writes it another way", () => {
    const source = 'x = { hash: false, toHash: (path, hashFn) => hashFn(path.join(":")) }';
    expect(withShortNames(source)).toContain(
      'x = { hash: true, toHash: (path, hashFn) => shortClassName(path.join(":")) }',
    );
    expect(() => withShortNames("x = {}")).toThrow("has @pandacss/dev changed?");
  });
});
