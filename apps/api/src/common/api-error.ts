import { HttpException } from '@nestjs/common';
import type { ErrorCode, ErrorDetail } from '@voyago/shared';

/** An error whose message is safe and useful to show to the person. */
export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    message: string,
    readonly extra: { details?: ErrorDetail[]; retryAfterSeconds?: number } = {},
  ) {
    super(message, status);
  }
}
