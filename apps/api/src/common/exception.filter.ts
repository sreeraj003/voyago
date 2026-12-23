import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ErrorCode, ErrorResponse } from '@voyago/shared';
import type { Request, Response } from 'express';
import { ApiError } from './api-error.js';

// The framework's own messages can describe internals, so each status gets a fixed one.
const BY_STATUS: Record<number, [ErrorCode, string]> = {
  400: ['BAD_REQUEST', 'The request could not be read.'],
  401: ['UNAUTHENTICATED', 'Log in to continue.'],
  403: ['FORBIDDEN', 'You don’t have access to this.'],
  404: ['NOT_FOUND', 'There is nothing at this address.'],
  413: ['BAD_REQUEST', 'The request is too large.'],
};
const UNEXPECTED: [ErrorCode, string] = [
  'INTERNAL_ERROR',
  'Something went wrong on our side. Try again.',
];

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const requestId = http.getRequest<Request>().id as string;

    const status = statusOf(exception);
    let [code, message] = BY_STATUS[status] ?? (status < 500 ? BY_STATUS[400]! : UNEXPECTED);
    let details: ErrorResponse['error']['details'];
    if (exception instanceof ApiError) {
      ({ code, message } = exception);
      details = exception.extra.details;
      const retryAfter = exception.extra.retryAfterSeconds;
      if (retryAfter !== undefined) response.setHeader('Retry-After', String(retryAfter));
    }
    // The cause is for the log only. Clients get the request id to quote.
    if (status >= 500) this.logger.error({ err: exception, requestId }, 'Request failed');

    const body: ErrorResponse = {
      error: { code, message, ...(details && { details }), requestId },
    };
    response.status(status).json(body);
  }
}

function statusOf(error: unknown): number {
  if (error instanceof HttpException) return error.getStatus();
  // Express's body parser throws plain errors that carry a 4xx status.
  const status = error instanceof Error && 'status' in error ? Number(error.status) : 500;
  return status >= 400 && status < 500 ? status : 500;
}
