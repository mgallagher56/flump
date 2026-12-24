// Flump's local Oxlint plugin (Vite+ migration, 3 Dec 2026). Eight Biome rules that guarded the
// repo have no full Oxlint equivalent, so they live here, written in the ESLint rule shape Oxlint's JS
// plugins take. Node loads this file directly (type stripping), so it uses erasable syntax only and
// imports nothing. Each rule's failing and passing cases are in `flump.test.ts`, checked against Biome 2.6.9; where
// Biome rejected valid markup the rule is looser, and the test names each such case.
//
//   no-react-native-raw-text            Biome noReactNativeRawText (apps/mobile)
//   react-native-platform-components    Biome useReactNativePlatformComponents (apps/mobile)
//   no-component-hook-factories         Biome noComponentHookFactories
//   no-svg-without-title                Biome noSvgWithoutTitle
//   no-string-case-mismatch             Biome noStringCaseMismatch
//   playwright-valid-describe-callback  Biome usePlaywrightValidDescribeCallback (apps/e2e)
//   no-assign-in-expressions            Biome noAssignInExpressions (Oxlint's no-cond-assign is narrower)
//   no-script-url                       Biome noScriptUrl (Oxlint's jsx-no-script-url misses {"..."})
//
// Two hold AGENTS.md section 17 instead (tests catch faults), and never had a Biome rule:
//
//   no-weak-test                        a test must check a value, not only that one exists
//   no-bare-skip                        a test is skipped on a stated condition or not at all

/** The parts of an ESTree node these rules read. */
interface Node {
  type: string;
  parent?: Node | null;
  [key: string]: unknown;
}

interface Context {
  filename?: string;
  getFilename?: () => string;
  report(descriptor: { node: Node; message: string }): void;
}

interface Rule {
  meta: { type: "problem"; docs: { description: string } };
  create(context: Context): Record<string, (node: Node) => void>;
}

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

function child(node: Node, key: string): Node | undefined {
  const value = node[key];
  return value && typeof value === "object" && "type" in value ? (value as Node) : undefined;
}

function children(node: Node, key: string): Array<Node> {
  const value = node[key];
  return Array.isArray(value) ? (value as Array<Node>) : [];
}

function fileName(context: Context): string {
  return context.filename ?? context.getFilename?.() ?? "";
}

/** `Text`, `Animated.Text`: the JSX element name as written. */
function jsxName(name: Node | undefined): string {
  if (!name) {
    return "";
  }
  if (name.type === "JSXIdentifier") {
    return String(name.name);
  }
  if (name.type === "JSXMemberExpression") {
    return `${jsxName(child(name, "object"))}.${jsxName(child(name, "property"))}`;
  }
  if (name.type === "JSXNamespacedName") {
    return `${jsxName(child(name, "namespace"))}:${jsxName(child(name, "name"))}`;
  }
  return "";
}

function isStringLiteral(node: Node | undefined): boolean {
  return node?.type === "Literal" && typeof node.value === "string";
}

/** A string literal, or a template literal: both render as raw text. */
function isTextExpression(node: Node | undefined): boolean {
  return isStringLiteral(node) || node?.type === "TemplateLiteral";
}

/** React Native renders a string only under one of these, however deep. */
const TEXT_COMPONENTS = new Set(["Text", "Animated.Text", "TSpan"]);
/** JSX drops whitespace-only text that spans lines; on one line it is a rendered string. */
const DROPPED_WHITESPACE = /^[ \t\r]*\n[ \t\r\n]*$/;

const noReactNativeRawText: Rule = {
  meta: { type: "problem", docs: { description: "Raw text must sit inside a <Text> component." } },
  create(context) {
    function check(node: Node): void {
      const parent = node.parent;
      if (parent?.type !== "JSXElement" && parent?.type !== "JSXFragment") {
        return;
      }
      for (let current: Node | null | undefined = parent; current; current = current.parent) {
        if (current.type !== "JSXElement") {
          continue;
        }
        if (TEXT_COMPONENTS.has(jsxName(child(child(current, "openingElement") as Node, "name")))) {
          return;
        }
      }
      context.report({
        node,
        message:
          "Raw text outside a <Text> component. Wrap it in Text from src/components; React Native renders bare strings only inside Text.",
      });
    }
    return {
      JSXText(node) {
        const text = String(node.raw ?? node.value);
        if (text !== "" && !DROPPED_WHITESPACE.test(text)) {
          check(node);
        }
      },
      JSXExpressionContainer(node) {
        if (isTextExpression(child(node, "expression"))) {
          check(node);
        }
      },
    };
  },
};

const PLATFORMS = [
  { suffix: "Android", file: /\.android\.[cm]?[jt]sx?$/, label: "Android", fileLabel: ".android" },
  { suffix: "IOS", file: /\.ios\.[cm]?[jt]sx?$/, label: "iOS", fileLabel: ".ios" },
];

const reactNativePlatformComponents: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Platform-specific React Native components only in files for that platform.",
    },
  },
  create(context) {
    const file = fileName(context);
    const seen = new Set<string>();
    return {
      ImportDeclaration(node) {
        if (child(node, "source")?.value !== "react-native") {
          return;
        }
        for (const specifier of children(node, "specifiers")) {
          if (specifier.type !== "ImportSpecifier") {
            continue;
          }
          const imported = child(specifier, "imported");
          const name = String(imported?.name ?? imported?.value ?? "");
          const platform = PLATFORMS.find((p) => name.endsWith(p.suffix));
          if (!platform) {
            continue;
          }
          seen.add(platform.label);
          if (seen.size > 1) {
            context.report({
              node: specifier,
              message: `${name} mixes Android and iOS components in one file. Split them into .android and .ios files.`,
            });
          } else if (!platform.file.test(file)) {
            context.report({
              node: specifier,
              message: `${name} is a ${platform.label} component. Import it only in a ${platform.fileLabel} file.`,
            });
          }
        }
      },
    };
  },
};

const COMPONENT_NAME = /^[A-Z]/;
const HOOK_NAME = /^use[A-Z]/;

/** A method body is not a factory (Biome skips methods), but a function around the class is. */
function isMethod(node: Node): boolean {
  const parent = node.parent;
  return (
    node.type === "FunctionExpression" &&
    (parent?.type === "MethodDefinition" ||
      (parent?.type === "Property" && (parent.method === true || parent.kind !== "init")))
  );
}

const MOCK_FACTORIES = new Set(["mock", "doMock"]);
const MOCK_OBJECTS = new Set(["vi", "jest"]);

/** The factory passed to `vi.mock()` or `jest.mock()` stands in for a module, so Biome skips it. */
function isMockFactory(node: Node): boolean {
  const call = node.parent;
  if (call?.type !== "CallExpression" || !children(call, "arguments").includes(node)) {
    return false;
  }
  const callee = child(call, "callee");
  return (
    callee?.type === "MemberExpression" &&
    MOCK_OBJECTS.has(String(child(callee, "object")?.name)) &&
    MOCK_FACTORIES.has(String(child(callee, "property")?.name))
  );
}

/** A function taking a component (a PascalCase parameter) is a higher-order component: allowed. */
function takesComponent(node: Node): boolean {
  return children(node, "params").some((param) => {
    const id = param.type === "AssignmentPattern" ? child(param, "left") : param;
    return id?.type === "Identifier" && COMPONENT_NAME.test(String(id.name));
  });
}

/**
 * The function a definition is nested in, when that makes it a factory. Methods are skipped, as
 * Biome skips them; anything inside a mock factory or a higher-order component is not a factory.
 */
function insideMockFactory(node: Node): boolean {
  for (let current = node.parent; current; current = current.parent) {
    if (FUNCTION_TYPES.has(current.type) && isMockFactory(current)) {
      return true;
    }
  }
  return false;
}

function enclosingFunction(node: Node): Node | undefined {
  if (insideMockFactory(node)) {
    return undefined;
  }
  for (let current = node.parent; current; current = current.parent) {
    if (!FUNCTION_TYPES.has(current.type) || isMethod(current)) {
      continue;
    }
    return takesComponent(current) ? undefined : current;
  }
  return undefined;
}

/** The name a function is defined under: its own, or the variable it is assigned to. */
function definedName(node: Node): { name: string; at: Node } | undefined {
  const id = child(node, "id");
  if (id?.type === "Identifier") {
    return { name: String(id.name), at: id };
  }
  const parent = node.parent;
  let target: Node | undefined;
  if (parent?.type === "VariableDeclarator" && child(parent, "init") === node) {
    target = child(parent, "id");
  } else if (parent?.type === "AssignmentExpression" && child(parent, "right") === node) {
    target = child(parent, "left");
  } else if (parent?.type === "Property" && child(parent, "value") === node && !parent.computed) {
    target = child(parent, "key");
  }
  if (target?.type === "Identifier") {
    return { name: String(target.name), at: target };
  }
  return undefined;
}

const noComponentHookFactories: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Define React components and hooks at module level, not inside functions.",
    },
  },
  create(context) {
    function check(node: Node): void {
      const defined = definedName(node);
      if (!defined || isMethod(node) || !enclosingFunction(node)) {
        return;
      }
      // A hook as an object property is a mock's or a context value's member, not a definition.
      const isProperty = node.parent?.type === "Property";
      const kind = HOOK_NAME.test(defined.name)
        ? isProperty
          ? undefined
          : "hook"
        : COMPONENT_NAME.test(defined.name)
          ? "component"
          : undefined;
      if (!kind) {
        return;
      }
      context.report({
        node: defined.at,
        message: `The ${kind} ${defined.name} is defined inside another function, so React sees a new ${kind} on every call. Move it to module level and pass what it needs as props or arguments.`,
      });
    }
    return {
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check,
    };
  },
};

function attribute(opening: Node, name: string): Node | undefined {
  return children(opening, "attributes").find(
    (a) => a.type === "JSXAttribute" && jsxName(child(a, "name")) === name,
  );
}

/** The attribute's value when it is a plain string or a literal in braces; null for a bare name. */
function attributeValue(attr: Node | undefined): string | boolean | null | undefined {
  if (!attr) {
    return undefined;
  }
  const value = child(attr, "value");
  if (!value) {
    return null;
  }
  if (value.type === "Literal") {
    return value.value as string;
  }
  if (value.type === "JSXExpressionContainer") {
    const expression = child(value, "expression");
    if (expression?.type === "Literal") {
      return expression.value as string | boolean;
    }
  }
  return undefined;
}

function hasValue(attr: Node | undefined): boolean {
  if (!attr) {
    return false;
  }
  const value = attributeValue(attr);
  return value !== "" && value !== null;
}

const SVG_IMAGE_ROLES = new Set(["img", "graphics-document", "graphics-symbol"]);

const noSvgWithoutTitle: Rule = {
  meta: {
    type: "problem",
    docs: { description: "An <svg> needs a title or an accessible label." },
  },
  create(context) {
    return {
      JSXElement(node) {
        const opening = child(node, "openingElement") as Node;
        // An empty self-closing <svg /> draws nothing; Biome checks only an svg with content.
        if (jsxName(child(opening, "name")) !== "svg" || opening.selfClosing) {
          return;
        }
        const hidden = attributeValue(attribute(opening, "aria-hidden"));
        if (hidden === true || hidden === "true" || hidden === null) {
          return;
        }
        const hasTitle = children(node, "children").some(
          (c) =>
            c.type === "JSXElement" &&
            jsxName(child(child(c, "openingElement") as Node, "name")) === "title" &&
            children(c, "children").some(
              (t) =>
                t.type === "JSXExpressionContainer" ||
                (t.type === "JSXText" && String(t.value).trim() !== ""),
            ),
        );
        const labelled =
          attribute(opening, "aria-label") || hasValue(attribute(opening, "aria-labelledby"));
        const roleAttr = attribute(opening, "role");
        const role = attributeValue(roleAttr);
        // A static role other than an image role says the svg is not an image (Biome passes it).
        if (roleAttr && typeof role === "string" && role !== "" && !SVG_IMAGE_ROLES.has(role)) {
          return;
        }
        if (hasTitle || labelled) {
          return;
        }
        context.report({
          node: opening,
          message:
            'This <svg> has no title or label. Add a <title>, aria-labelledby, or role="img" with aria-label; mark a decorative one aria-hidden="true".',
        });
      },
    };
  },
};

/** "upper" or "lower" when the node is `x.toUpperCase()` or `x.toLowerCase()`. */
function caseCall(input: Node | undefined): "upper" | "lower" | undefined {
  const node = input?.type === "ChainExpression" ? child(input, "expression") : input;
  if (node?.type !== "CallExpression" || children(node, "arguments").length > 0) {
    return undefined;
  }
  const callee = child(node, "callee");
  if (callee?.type !== "MemberExpression" || callee.computed) {
    return undefined;
  }
  const name = child(callee, "property")?.name;
  if (name === "toUpperCase") {
    return "upper";
  }
  if (name === "toLowerCase") {
    return "lower";
  }
  return undefined;
}

function literalText(node: Node | undefined): string | undefined {
  if (isStringLiteral(node)) {
    return node?.value as string;
  }
  if (node?.type === "TemplateLiteral" && children(node, "expressions").length === 0) {
    const [quasi] = children(node, "quasis");
    const cooked = (quasi?.value as { cooked?: string } | undefined)?.cooked;
    return typeof cooked === "string" ? cooked : undefined;
  }
  return undefined;
}

function mismatches(kind: "upper" | "lower", text: string): boolean {
  return kind === "upper" ? text !== text.toUpperCase() : text !== text.toLowerCase();
}

const COMPARISONS = new Set(["==", "==="]);

const noStringCaseMismatch: Rule = {
  meta: {
    type: "problem",
    docs: { description: "A case-changed string never equals a value in the other case." },
  },
  create(context) {
    function report(node: Node, kind: "upper" | "lower"): void {
      context.report({
        node,
        message: `This compares ${kind === "upper" ? "an upper" : "a lower"}-cased string with a value that is not ${kind} case, so it can never match.`,
      });
    }
    return {
      BinaryExpression(node) {
        if (!COMPARISONS.has(String(node.operator))) {
          return;
        }
        const left = child(node, "left");
        const right = child(node, "right");
        for (const [call, other] of [
          [left, right],
          [right, left],
        ] as const) {
          const kind = caseCall(call);
          const text = literalText(other);
          if (kind && text !== undefined && mismatches(kind, text)) {
            report(other as Node, kind);
          }
        }
      },
      SwitchStatement(node) {
        const kind = caseCall(child(node, "discriminant"));
        if (!kind) {
          return;
        }
        for (const switchCase of children(node, "cases")) {
          const test = child(switchCase, "test");
          const text = literalText(test);
          if (text !== undefined && mismatches(kind, text)) {
            report(test as Node, kind);
          }
        }
      },
    };
  },
};

const DESCRIBE_MODIFIERS = new Set(["only", "skip", "serial", "parallel", "fixme"]);

/** `test.describe(...)`, `describe(...)` and their modifiers, `test.describe.serial.only` included. */
function isPlaywrightDescribe(callee: Node | undefined): boolean {
  if (callee?.type === "Identifier") {
    return callee.name === "describe";
  }
  let current = callee;
  while (current?.type === "MemberExpression" && !current.computed) {
    const property = String(child(current, "property")?.name ?? "");
    const object = child(current, "object");
    if (property === "describe") {
      return object?.type === "Identifier" && object.name === "test";
    }
    if (!DESCRIBE_MODIFIERS.has(property)) {
      return false;
    }
    if (object?.type === "Identifier") {
      return object.name === "describe";
    }
    current = object;
  }
  return false;
}

const playwrightValidDescribeCallback: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "A test.describe() callback is a synchronous function with no parameters.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!isPlaywrightDescribe(child(node, "callee"))) {
          return;
        }
        const args = children(node, "arguments");
        const callback = args.at(-1);
        if (!callback || !FUNCTION_TYPES.has(callback.type)) {
          context.report({
            node,
            message: "test.describe() needs a callback function as its last argument.",
          });
          return;
        }
        if (callback.async) {
          context.report({
            node: callback,
            message: "A test.describe() callback must not be async.",
          });
        }
        if (children(callback, "params").length > 0) {
          context.report({
            node: callback,
            message: "A test.describe() callback takes no parameters.",
          });
        }
      },
    };
  },
};

/** Where an assignment is a statement in its own right (Biome allows these). */
function isStatementPosition(node: Node): boolean {
  const parent = node.parent;
  if (!parent) {
    return false;
  }
  switch (parent.type) {
    case "ExpressionStatement":
      return true;
    case "ArrowFunctionExpression":
      return child(parent, "body") === node;
    case "ForStatement":
      return child(parent, "init") === node || child(parent, "update") === node;
    case "SequenceExpression":
    case "ChainExpression":
    case "ParenthesizedExpression":
      return isStatementPosition(parent);
    case "AssignmentExpression":
      return child(parent, "right") === node && isStatementPosition(parent);
    default:
      return false;
  }
}

const noAssignInExpressions: Rule = {
  meta: {
    type: "problem",
    docs: { description: "An assignment is a statement, not part of an expression." },
  },
  create(context) {
    return {
      AssignmentExpression(node) {
        if (isStatementPosition(node)) {
          return;
        }
        context.report({
          node,
          message:
            "This assignment sits inside another expression, where it reads like a comparison. Assign on its own line first.",
        });
      },
    };
  },
};

/** The attribute's text when it is a string, a string in braces or a template with no expressions. */
function attributeText(attr: Node): string | undefined {
  const value = child(attr, "value");
  if (!value) {
    return undefined;
  }
  if (value.type === "Literal") {
    return typeof value.value === "string" ? value.value : undefined;
  }
  if (value.type === "JSXExpressionContainer") {
    return literalText(child(value, "expression"));
  }
  return undefined;
}

/** Schemes that can run code when a link is followed (CodeQL js/incomplete-url-scheme-check). */
const SCRIPT_SCHEMES = ["javascript:", "vbscript:", "data:"] as const;

const scriptScheme = (href: string): string | undefined => {
  const lower = href.trim().toLowerCase();
  return SCRIPT_SCHEMES.find((scheme) => lower.startsWith(scheme));
};

const noScriptUrl: Rule = {
  meta: {
    type: "problem",
    docs: { description: "No javascript:, vbscript: or data: URLs in an href." },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (jsxName(child(node, "name")) !== "href") {
          return;
        }
        const text = attributeText(node);
        const scheme = text === undefined ? undefined : scriptScheme(text);
        if (scheme === undefined) {
          return;
        }
        context.report({
          node,
          message: `A ${scheme} URL can run code from a link. Use a button with an onClick handler.`,
        });
      },
    };
  },
};

const TEST_NAMES = new Set(["it", "test"]);
const SKIPPABLE = new Set(["it", "test", "describe"]);
/**
 * Matchers that pass for almost any value (AGENTS.md section 17). An inline snapshot is not one:
 * the expected value is written out in the test, where a reader checks it.
 */
const WEAK_MATCHERS = new Set([
  "toBeDefined",
  "toBeTruthy",
  "toMatchSnapshot",
  "toMatchFileSnapshot",
]);
/** The same, after `.not`. */
const WEAK_NEGATED_MATCHERS = new Set(["toThrow", "toThrowError", "toBeUndefined"]);
/** A helper that asserts for the test: `expectPageRules(...)`, `assertSaved(...)`, `assert.equal`. */
const ASSERTING_HELPER = /^(?:expect|assert)[A-Z]|^assert$/;
/**
 * Testing Library's queries by their full names, so a repository's `findByEmail` is not one. These
 * throw when nothing matches, so a test that calls one checks that the element is there.
 */
const THROWING_QUERY =
  /^(?:get|find)(?:All)?By(?:Role|Text|LabelText|PlaceholderText|DisplayValue|AltText|Title|TestId)$/;
/** Those, and the lookups that give null when nothing matches, which only `toBeTruthy` catches. */
const ELEMENT_QUERY = new RegExp(
  `${THROWING_QUERY.source}|^(?:queryBy(?:Role|Text|LabelText|PlaceholderText|DisplayValue|AltText|Title|TestId)|querySelector|getElementById)$`,
);

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && "type" in value;
}

function identifierName(node: Node | undefined): string {
  return node?.type === "Identifier" ? String(node.name) : "";
}

/** The method name of `a.b`, or "" for anything else. */
function propertyName(node: Node | undefined): string {
  return node?.type === "MemberExpression" && node.computed !== true
    ? identifierName(child(node, "property"))
    : "";
}

/** `test.describe.skip` as `["test", "describe", "skip"]`; empty for anything but plain names. */
function dottedNames(node: Node | undefined): Array<string> {
  if (node?.type !== "MemberExpression") {
    const name = identifierName(node);
    return name ? [name] : [];
  }
  const before = dottedNames(child(node, "object"));
  const name = propertyName(node);
  return before.length && name ? [...before, name] : [];
}

/** Every node under `node`, itself included. */
function* descendants(node: Node): Generator<Node> {
  yield node;
  for (const key of Object.keys(node)) {
    if (key === "parent") {
      continue;
    }
    for (const value of [node[key]].flat()) {
      if (isNode(value)) {
        yield* descendants(value);
      }
    }
  }
}

/** What may follow `it` or `test` in a call that still declares one test. */
const TEST_MODIFIERS = new Set(
  "only skip fails failing concurrent sequential each for skipIf runIf".split(" "),
);

/** `it(...)`, `it.only(...)`, `it.each(rows)(...)`: not `test.beforeEach(...)`. */
function declaresTest(callee: Node | undefined): boolean {
  // `it.each(rows)` and it.each`table` are themselves called with the title and the test.
  const inner = child(callee ?? { type: "" }, "callee") ?? child(callee ?? { type: "" }, "tag");
  const [name = "", ...modifiers] = dottedNames(inner ?? callee);
  return TEST_NAMES.has(name) && modifiers.every((m) => TEST_MODIFIERS.has(m));
}

function queriesElement(node: Node, query: RegExp, elements: ReadonlySet<string>): boolean {
  for (const part of descendants(node)) {
    const name = identifierName(part);
    if (name && (query.test(name) || elements.has(name))) {
      return true;
    }
  }
  return false;
}

/** The names a test gives to elements it looked up: `const save = screen.getByRole(...)`. */
function elementNames(body: Node, query: RegExp): Set<string> {
  const names = new Set<string>();
  for (const part of descendants(body)) {
    const init = part.type === "VariableDeclarator" ? child(part, "init") : undefined;
    if (init && queriesElement(init, query, names)) {
      names.add(identifierName(child(part, "id")));
    }
  }
  names.delete("");
  return names;
}

/** The `expect(...)` call a matcher hangs off, through `.not`, `.resolves` and `.rejects`. */
function expectCall(matcher: Node): Node | undefined {
  let current = child(matcher, "object");
  while (current?.type === "MemberExpression") {
    current = child(current, "object");
  }
  // `expect(x)` and `expect.soft(x)`, not `price.toString()`.
  const [root] = dottedNames(child(current ?? { type: "" }, "callee"));
  return root === "expect" ? current : undefined;
}

function isAssertingHelper(callee: Node): boolean {
  const names = dottedNames(callee);
  // Supertest's `request(app).get("/x").expect(401)` asserts too.
  return (
    propertyName(callee) === "expect" ||
    ASSERTING_HELPER.test(names[0] ?? "") ||
    ASSERTING_HELPER.test(names.at(-1) ?? propertyName(callee))
  );
}

/** Whether the test asserts something, and only with matchers almost any value passes. */
function assertsWeakly(body: Node): boolean {
  const present = elementNames(body, THROWING_QUERY);
  const lookedUp = elementNames(body, ELEMENT_QUERY);
  // Inside `expect(...)` sits the code under test, whatever its name: `expect(() => assertSafe(x))`.
  const underTest = new Set<Node>();
  let weak = false;
  for (const part of descendants(body)) {
    const callee = part.type === "CallExpression" ? child(part, "callee") : undefined;
    if (!callee) {
      continue;
    }
    if (identifierName(callee) === "expect") {
      for (const argument of children(part, "arguments")) {
        for (const inside of descendants(argument)) {
          underTest.add(inside);
        }
      }
    }
    if (!underTest.has(part) && isAssertingHelper(callee)) {
      return false;
    }
    const matcher = propertyName(callee);
    const expected = /^to[A-Z]/.test(matcher) ? expectCall(callee) : undefined;
    if (!expected) {
      continue;
    }
    const negated = propertyName(child(callee, "object")) === "not";
    const isWeak = (negated ? WEAK_NEGATED_MATCHERS : WEAK_MATCHERS).has(matcher);
    const checksElement = children(expected, "arguments").some((a) =>
      matcher === "toBeTruthy"
        ? queriesElement(a, ELEMENT_QUERY, lookedUp)
        : queriesElement(a, THROWING_QUERY, present),
    );
    if (!isWeak || checksElement) {
      return false;
    }
    weak = true;
  }
  return weak;
}

const noWeakTest: Rule = {
  meta: {
    type: "problem",
    docs: { description: "A test must assert a value, not only that something exists." },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!declaresTest(child(node, "callee"))) {
          return;
        }
        const callback = children(node, "arguments").find((a) => FUNCTION_TYPES.has(a.type));
        const body = callback && child(callback, "body");
        if (!body || !assertsWeakly(body)) {
          return;
        }
        context.report({
          node: child(node, "callee") ?? node,
          message:
            "This test passes for almost any result: toBeDefined, toBeTruthy, not.toThrow and snapshot files are never the only assertion (AGENTS.md section 17). Assert the value, state or call you expect.",
        });
      },
    };
  },
};

/** The names of a skipping call, or none: `["test", "skip"]`, `["xit"]`. */
function skipping(callee: Node | undefined): Array<string> {
  const names = dottedNames(callee);
  const [name = "", ...modifiers] = names;
  const skips = modifiers.some((m) => m === "skip" || m === "fixme");
  return /^x(?:it|test|describe)$/.test(name) || (SKIPPABLE.has(name) && skips) ? names : [];
}

const noBareSkip: Rule = {
  meta: {
    type: "problem",
    docs: { description: "A test is skipped on a stated condition, or not at all." },
  },
  create(context) {
    const report = (node: Node): void =>
      context.report({
        node,
        message:
          "A skipped test checks nothing (AGENTS.md section 17). Fix it or delete it with the reason in the PR; to skip on a condition, use skipIf(condition).",
      });
    return {
      // it.skip.each`table`(...)
      TaggedTemplateExpression(node) {
        if (skipping(child(node, "tag")).length) {
          report(node);
        }
      },
      CallExpression(node) {
        const names = skipping(child(node, "callee"));
        if (!names.length) {
          return;
        }
        // Only Playwright's `test.skip(condition, why)` can name a condition. There a title, a
        // literal `true`, nothing, or a test function is a bare skip.
        const [first, ...rest] = children(node, "arguments");
        const statesCondition =
          names.length === 2 &&
          names[0] === "test" &&
          first !== undefined &&
          first.type !== "Literal" &&
          !isTextExpression(first) &&
          !(FUNCTION_TYPES.has(first.type) && !rest.length) &&
          !rest.some((a) => FUNCTION_TYPES.has(a.type));
        if (!statesCondition) {
          report(node);
        }
      },
    };
  },
};

const EFFECT_CALLS = new Set([
  "useEffect",
  "useFocusEffect",
  "useInsertionEffect",
  "useIsomorphicLayoutEffect",
  "useLayoutEffect",
]);

const HOOK_FILE = /(?:^|\/)(?:use[A-Z][^/]*|(?:hooks|device)\/[^/]+)\.ts$/;
const TEST_FILE = /\.(?:test|spec|stories|states)\.tsx?$|\/(?:test|testing|e2e)\//;

function importedName(specifier: Node): string {
  return String(child(specifier, "imported")?.name ?? "");
}

const noEffectOutsideHooks: Rule = {
  meta: {
    type: "problem",
    docs: { description: "React effects live in named hooks, not in pages or components." },
  },
  create(context) {
    const file = fileName(context).replaceAll("\\", "/");
    const isExempt = HOOK_FILE.test(file) || TEST_FILE.test(file);
    const effects = new Set<string>();
    const reacts = new Set(["React"]);
    return {
      ImportDeclaration(node) {
        for (const specifier of children(node, "specifiers")) {
          if (EFFECT_CALLS.has(importedName(specifier))) {
            effects.add(String(child(specifier, "local")?.name));
          }
          if (specifier.type !== "ImportSpecifier" && child(node, "source")?.value === "react") {
            reacts.add(String(child(specifier, "local")?.name));
          }
        }
      },
      VariableDeclarator(node) {
        const pattern = child(node, "id");
        if (pattern?.type !== "ObjectPattern" || !reacts.has(String(child(node, "init")?.name))) {
          return;
        }
        for (const property of children(pattern, "properties")) {
          if (EFFECT_CALLS.has(String(child(property, "key")?.name))) {
            effects.add(String(child(property, "value")?.name));
          }
        }
      },
      CallExpression(node) {
        const callee = child(node, "callee");
        const name = String(
          (callee?.type === "MemberExpression" ? child(callee, "property") : callee)?.name,
        );
        const isEffect =
          callee?.type === "MemberExpression"
            ? reacts.has(String(child(callee, "object")?.name)) && EFFECT_CALLS.has(name)
            : effects.has(name);
        if (isEffect && !isExempt) {
          context.report({
            node,
            message:
              "An effect belongs in a named hook, not in a page or component. Work the value out while rendering, act in the event handler, or use a shared hook: useEventListener and useFocusWhen in @repo/ui, or apps/mobile/src/device on the phone. If none fits, write a use*.ts hook with its own test.",
          });
        }
      },
    };
  },
};

export default {
  meta: { name: "flump" },
  rules: {
    "no-react-native-raw-text": noReactNativeRawText,
    "react-native-platform-components": reactNativePlatformComponents,
    "no-component-hook-factories": noComponentHookFactories,
    "no-svg-without-title": noSvgWithoutTitle,
    "no-string-case-mismatch": noStringCaseMismatch,
    "playwright-valid-describe-callback": playwrightValidDescribeCallback,
    "no-assign-in-expressions": noAssignInExpressions,
    "no-script-url": noScriptUrl,
    "no-weak-test": noWeakTest,
    "no-bare-skip": noBareSkip,
    "no-effect-outside-hooks": noEffectOutsideHooks,
  },
};
