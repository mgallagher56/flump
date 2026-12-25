import type { BusinessPeriod } from "@flump/finance-engine/business-money";
import { PRODUCT } from "@flump/product";
import { downloadFile } from "~/utils/downloadFile";

const FILENAME = /filename="(business-year-pack-\d{4}-\d{2}-\d{2}\.zip)"/i;

export const downloadYearPack = ({ from, to }: BusinessPeriod): Promise<void> =>
  downloadFile(`/app/business/year-pack?${new URLSearchParams({ from, to })}`, {
    filename: FILENAME,
    fallback: `${PRODUCT.fileSlug}-year-pack.zip`,
  });
