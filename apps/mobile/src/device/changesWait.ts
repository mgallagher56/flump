import { createContext, useContext } from "react";

/**
 * Whether changes kept on this phone still wait to be sent, given by the outbox's provider; null
 * where nothing is kept.
 */
export const ChangesWaitContext = createContext<boolean | null>(null);

/** Everything kept here has been sent, so "It is sent when you reconnect" is no longer true. */
export const useAllSent = () => useContext(ChangesWaitContext) === false;
