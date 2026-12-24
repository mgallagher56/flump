import { ImportBatchListResponse } from "@flump/api-contract";
import type { ImportBatch } from "@flump/finance-engine/imports";
import type { ReactElement } from "react";
import { data, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { ImportsListPage } from "~/features/imports/components/ImportsListPage/ImportsListPage";
import { useDiscardImport } from "~/features/imports/useImportActions";
import { backendFetchAll } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Imports | Flump" }];

/** The user's staged, saved, undone and expired imports (E17 re-plan PR E). */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/imports"));
  }
  try {
    const batches: Array<ImportBatch> = await backendFetchAll("/imports", {
      accessToken,
      signal: args.request.signal,
      schema: ImportBatchListResponse,
    });
    return data({ batches });
  } catch (error) {
    throwRouteError(error);
  }
};

const Imports = (): ReactElement => {
  const { batches } = useLoaderData<typeof loader>();
  const onDiscard = useDiscardImport();
  return <ImportsListPage batches={batches} onDiscard={onDiscard} />;
};
export default Imports;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
