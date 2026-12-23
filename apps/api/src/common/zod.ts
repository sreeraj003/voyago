import { applyDecorators, HttpStatus, type PipeTransform } from '@nestjs/common';
import { ApiBody, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { ApiError } from './api-error.js';

/** Validates a body with a schema from @voyago/shared. Unknown keys are dropped. */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      'Check the highlighted fields and try again.',
      {
        details: result.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    );
  }
}

type OpenApiSchema = NonNullable<
  Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>['schema']
>;

const openApi = (schema: z.ZodType, io: 'input' | 'output') =>
  z.toJSONSchema(schema, { target: 'openapi-3.0', io, unrepresentable: 'any' }) as OpenApiSchema;

/** Documents a route from the same schemas that validate it. */
export function ApiContract(contract: {
  body?: z.ZodType;
  status: number;
  response?: z.ZodType;
  description?: string;
}) {
  const { body, status, response, description = '' } = contract;
  return applyDecorators(
    ...(body ? [ApiBody({ schema: openApi(body, 'input') })] : []),
    ApiResponse({
      status,
      description,
      ...(response && { schema: openApi(response, 'output') }),
    }),
  );
}
