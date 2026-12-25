import { useRef } from "react";

export function useAddKey(
  first: () => string,
  next: () => string = first,
): (entry: object) => string {
  const last = useRef<{ body: string; key: string } | null>(null);
  return (entry) => {
    const body = JSON.stringify(entry);
    if (last.current?.body !== body) {
      last.current = { body, key: last.current ? next() : first() };
    }
    return last.current.key;
  };
}
