/**
 * Hands the API client and the session's query cache to screens (O5 seam 2: screens reach data only
 * through `src/data`). The client is null in a misconfigured build or before sign-in exists; a
 * data hook then reports an error instead of calling anything. Each cache belongs to one signed-in
 * session (`useSessionQueryClient`), and the client handed out with it sends only while it does.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import type { PictureDevice } from "../device/choosePicture";
import type { ReceiptDevice } from "./receiptFiles";
import { useStillCurrent } from "./sessionQueryClient";

const ApiContext = createContext<ApiClient | null>(null);
const ReceiptContext = createContext<ReceiptDevice | null>(null);
const PictureContext = createContext<PictureDevice | null>(null);
const ImportWriteContext = createContext<ApiClient | null>(null);

/** Why a request from a session that has ended is refused before it leaves the phone. */
const SIGNED_OUT_CODE = "signed_out";

function refuse(path: string): Promise<never> {
  const error = new BackendError("unauthorised", path);
  error.code = SIGNED_OUT_CODE;
  return Promise.reject(error);
}

/**
 * The client as one session's screens hold it: once that session's cache has been let go, a request
 * that needs the person (the next step of a save that answered late) is refused before it is sent,
 * so it never goes with the next person's token. The routes open to anybody still go.
 */
function forSession(client: ApiClient, current: () => boolean): ApiClient {
  return {
    request: (path: string, options: never) =>
      current() ? client.request(path, options) : refuse(path),
    requestPage: (path, options) => (current() ? client.requestPage(path, options) : refuse(path)),
    requestPublic: (path, options) => client.requestPublic(path, options),
    getClientPolicy: (signal) => client.getClientPolicy(signal),
  };
}

/**
 * The receipt's phone side as one session's screens hold it: its upload (the receipt of a record
 * whose save answered after sign-out) and its download go with the person's token, so they go only
 * while the session does. Picking, shrinking and the files on the phone need nobody.
 */
function receiptsForSession(receipts: ReceiptDevice, current: () => boolean): ReceiptDevice {
  return {
    ...receipts,
    uploadApi: forSession(receipts.uploadApi, current),
    download: (path, mimeType) =>
      current() ? receipts.download(path, mimeType) : Promise.resolve({ kind: "ended" }),
  };
}

export function ApiProvider({
  client,
  queryClient,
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
  children: ReactNode;
}) {
  const stillCurrent = useStillCurrent(queryClient);
  // Everything handed below that sends with the person's token is tied to this session. The
  // pictures are not: choosing one sends nothing (the profile save sends it, through `client`).
  const session = useMemo(() => {
    const current = () => stillCurrent(queryClient);
    return {
      client: client && forSession(client, current),
      importWriteClient: importWriteClient && forSession(importWriteClient, current),
      receipts: receipts && receiptsForSession(receipts, current),
    };
  }, [client, importWriteClient, receipts, queryClient, stillCurrent]);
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
      <ApiContext.Provider value={session.client}>
        <ReceiptContext.Provider value={session.receipts}>
          <PictureContext.Provider value={pictures}>
            <ImportWriteContext.Provider value={session.importWriteClient}>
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
