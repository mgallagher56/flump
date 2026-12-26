import type { LoaderFunctionArgs } from "react-router";
import { yearPackDownload } from "~/features/business/yearPack.server";

export const loader = (args: LoaderFunctionArgs) => yearPackDownload(args);
