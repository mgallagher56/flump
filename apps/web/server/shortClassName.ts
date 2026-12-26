const LONG = 20;
const LETTERS = 26;
const LENGTH = 6;

export function shortClassName(name: string): string {
  if (name.length < LONG || !name.includes("_")) {
    return name;
  }
  let hash = 5381;
  for (let i = name.length; i > 0;) {
    hash = (hash * 33) ^ name.charCodeAt(--i);
  }
  let rest = hash >>> 0;
  let short = "";
  for (let i = 0; i < LENGTH; i++) {
    short += String.fromCharCode(97 + (rest % LETTERS));
    rest = Math.floor(rest / LETTERS);
  }
  return short;
}
