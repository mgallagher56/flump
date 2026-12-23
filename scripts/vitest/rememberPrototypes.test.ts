import { describe, expect, test } from "bun:test";
import { rememberPrototypes } from "./rememberPrototypes";

const page = () => {
  class Base {
    scroll() {
      return "base";
    }
  }
  class Element extends Base {
    focus() {
      return "focus";
    }
    get width() {
      return 0;
    }
  }
  return { Base, Element, title: "not a class" };
};

describe("rememberPrototypes", () => {
  test("puts back a replaced method and a replaced getter", () => {
    const scope = page();
    const restore = rememberPrototypes(scope);
    scope.Element.prototype.focus = () => "mock";
    Object.defineProperty(scope.Element.prototype, "width", { configurable: true, get: () => 300 });
    restore();
    expect(new scope.Element().focus()).toBe("focus");
    expect(new scope.Element().width).toBe(0);
  });

  test("puts back a method that was removed, and removes one that was added", () => {
    const scope = page();
    const restore = rememberPrototypes(scope);
    Reflect.deleteProperty(scope.Element.prototype, "focus");
    Object.assign(scope.Element.prototype, { animate: () => "mock" });
    restore();
    expect(new scope.Element().focus()).toBe("focus");
    expect("animate" in scope.Element.prototype).toBe(false);
  });

  test("reaches a class that is only a parent of one in the scope", () => {
    const { Base, Element } = page();
    const restore = rememberPrototypes({ Element });
    Base.prototype.scroll = () => "mock";
    restore();
    expect(new Element().scroll()).toBe("base");
  });
});
