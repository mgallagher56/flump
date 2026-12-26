import { useState } from "react";

export function useTurnOnBiometrics(ask: () => Promise<boolean>) {
  const [asking, setAsking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  async function turnOn(): Promise<boolean> {
    setAsking(true);
    setHasFailed(false);
    const isOn = await ask();
    setAsking(false);
    setHasFailed(!isOn);
    return isOn;
  }
  return { asking, hasFailed, turnOn };
}
