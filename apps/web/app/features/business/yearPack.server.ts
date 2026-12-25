import { BusinessYearPackQuery } from "@flump/api-contract";
import type { LoaderFunctionArgs } from "react-router";
import { streamDownload } from "~/services/download.server";
import type { DownloadDeps } from "~/services/download.server";

export async function yearPackDownload(
  args: LoaderFunctionArgs,
  deps?: DownloadDeps,
): Promise<Response> {
  const asked = Object.fromEntries(new URL(args.request.url).searchParams);
  const period = BusinessYearPackQuery.safeParse(asked);
  if (!period.success) {
    return new Response(null, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const { from, to } = period.data;
  return streamDownload(
    args,
    {
      path: `/business/year-pack?${new URLSearchParams({ from, to })}`,
      contentType: "application/zip",
      filename: /^business-year-pack-\d{4}-\d{2}-\d{2}\.zip$/,
      fallback: `business-year-pack-${to}.zip`,
      headersTimeoutMs: 30_000,
    },
    deps,
  );
}
