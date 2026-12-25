import { PRODUCT } from "@flump/product";
import { Injectable } from "@nestjs/common";

@Injectable()
export class AppService {
  getHello(): string {
    return `${PRODUCT.name} API is running.`;
  }
}
