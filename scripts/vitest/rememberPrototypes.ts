const asObject = (value: unknown): object | null =>
  typeof value === "object" && value !== null ? value : null;

const prototypeOf = (value: unknown): object | null => {
  if (typeof value !== "function") {
    return null;
  }
  const prototype: unknown = value.prototype;
  return asObject(prototype);
};

const parentOf = (prototype: object): object | null => {
  const parent: unknown = Object.getPrototypeOf(prototype);
  return asObject(parent);
};

const sameProperty = (a: PropertyDescriptor | undefined, b: PropertyDescriptor) =>
  a !== undefined && a.value === b.value && a.get === b.get && a.set === b.set;

/**
 * Notes what every class on `scope` has on its prototype, and on the prototypes above it. The
 * function returned puts all of that back: a method a test replaced, added or removed.
 */
export const rememberPrototypes = (scope: object): (() => void) => {
  const saved = new Map<object, Map<PropertyKey, PropertyDescriptor>>();
  for (const property of Object.values(Object.getOwnPropertyDescriptors(scope))) {
    let prototype = prototypeOf(property.get ? property.get.call(scope) : property.value);
    while (prototype && prototype !== Object.prototype && !saved.has(prototype)) {
      const properties = new Map<PropertyKey, PropertyDescriptor>();
      for (const key of Reflect.ownKeys(prototype)) {
        properties.set(key, Object.getOwnPropertyDescriptor(prototype, key)!);
      }
      saved.set(prototype, properties);
      prototype = parentOf(prototype);
    }
  }
  return () => {
    for (const [prototype, properties] of saved) {
      for (const key of Reflect.ownKeys(prototype)) {
        if (!properties.has(key)) {
          Reflect.deleteProperty(prototype, key);
        }
      }
      for (const [key, property] of properties) {
        if (!sameProperty(Object.getOwnPropertyDescriptor(prototype, key), property)) {
          Object.defineProperty(prototype, key, property);
        }
      }
    }
  };
};
