/**
 * Hands the app's one API client and query client to screens (O5 seam 2: screens reach data only
 * through `src/data`). The client is null in a misconfigured build or before sign-in exists; a
 * data hook then reports an error instead of calling anything.
 */
import type { ApiClient } from "@flump/api-client";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useLayoutEffect } from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import type { PictureDevice } from "../device/choosePicture";
import type { ReceiptDevice } from "./receiptFiles";
import { forgetUnansweredTaxWrites } from "./unansweredTaxWrites";

const ApiContext = createContext<ApiClient | null>(null);
const ReceiptContext = createContext<ReceiptDevice | null>(null);
const PictureContext = createContext<PictureDevice | null>(null);
const ImportWriteContext = createContext<ApiClient | null>(null);

export function ApiProvider({
  client,
  queryClient,
  signedIn = true,
  receipts = null,
  pictures = null,
  importWriteClient = null,
  children,
}: {
  client: ApiClient | null;
  /** The phone's pickers, shrinking, upload client and receipt viewer files; null without them. */
  receipts?: ReceiptDevice | null;
  pictures?: PictureDevice | null;
  /**
   * The same API with a 60 second timeout, for committing and undoing an import: a big change set
   * takes the server longer than the default 15 seconds (web waits 60). Null where there is none.
   */
  importWriteClient?: ApiClient | null;
  queryClient: QueryClient;
  /** False once nobody is signed in: every cached answer is dropped from memory (plan 5.2). */
  signedIn?: boolean;
  children: ReactNode;
}) {
  // Before the signed-out screens' own effects: a read one of them has just started (the areas open to
  // everyone) would be dropped by the clearing and never answered.
  useLayoutEffect(() => {
    if (!signedIn) {
      queryClient.clear();
      forgetUnansweredTaxWrites(queryClient);
    }
  }, [signedIn, queryClient]);
  // Back in the foreground counts as focus: stale reads are fetched again, and screens that read
  // today's date (the check-in row) render again with it.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });
    return () => sub.remove();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <ApiContext.Provider value={client}>
        <ReceiptContext.Provider value={receipts}>
          <PictureContext.Provider value={pictures}>
            <ImportWriteContext.Provider value={importWriteClient}>
              {children}
            </ImportWriteContext.Provider>
          </PictureContext.Provider>
        </ReceiptContext.Provider>
      </ApiContext.Provider>
    </QueryClientProvider>
  );
}

export function useApi(): ApiClient | null {
  return useContext(ApiContext);
}

/** A tax record receipt's phone side (pick, shrink, upload, view); null in tests that give none. */
export function useReceiptDevice(): ReceiptDevice | null {
  return useContext(ReceiptContext);
}

export function usePictureDevice(): PictureDevice | null {
  return useContext(PictureContext);
}

/** The client for committing and undoing an import (see `importWriteClient`). */
export function useImportWriteApi(): ApiClient | null {
  return useContext(ImportWriteContext);
}
