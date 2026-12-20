import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import type {
  JsonSchemaType,
  JsonSchemaValidator,
  jsonSchemaValidator,
} from "@modelcontextprotocol/sdk/validation/types.js";

/**
 * The SDK client compiles every tool's output schema with Ajv on each `listTools` call, and a
 * client's first `callTool` runs one. Ajv caches by schema object, and each listing hands over
 * new objects, so a test that connected a client paid for all 22 compilations (about 120 ms
 * here, a second or more on a loaded CI runner) even to read one tool's result or a tool list.
 * That is what timed out output-size, assumptions and listInvoices on CI while they passed in a
 * fraction of the limit locally.
 *
 * This validator compiles a schema only when a result is first checked against it, and keeps the
 * compiled check by the schema's text, shared across the clients of one test file. Every result
 * is still validated against the real schema.
 */
const compiled = new Map<string, JsonSchemaValidator<unknown>>();
const ajv = new AjvJsonSchemaValidator();

export const cachedJsonSchemaValidator: jsonSchemaValidator = {
  getValidator<T>(schema: JsonSchemaType): JsonSchemaValidator<T> {
    const validate: JsonSchemaValidator<unknown> = (input) => {
      const key = JSON.stringify(schema);
      let validator = compiled.get(key);
      if (validator === undefined) {
        validator = ajv.getValidator<unknown>(schema);
        compiled.set(key, validator);
      }
      return validator(input);
    };
    return validate as JsonSchemaValidator<T>;
  },
};
