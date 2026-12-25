import { BusinessYearPackQuery } from "@flump/api-contract";
import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { streamDownload } from "../../common/stream-download";
import { RateLimit } from "../../security/rate-limit.decorator";
import { yearPackFileName } from "./year-pack-files";
import { YearPackService } from "./year-pack.service";

@Controller()
@UseGuards(AuthGuard)
export class YearPackController {
  constructor(private readonly yearPack: YearPackService) {}

  @Get("business/year-pack")
  @HttpCode(200)
  @RateLimit("dataExport")
  async download(
    @Req() req: AuthenticatedRequest,
    @Query() query: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const asked = BusinessYearPackQuery.safeParse(query);
    if (!asked.success) {
      throw new BadRequestException({ code: "bad_request", message: "Choose two real days." });
    }
    const records = await this.yearPack.read(req.user.id, asked.data);
    await streamDownload(
      res,
      { contentType: "application/zip", filename: yearPackFileName(asked.data) },
      (write) => this.yearPack.write(records, write),
    );
  }
}
