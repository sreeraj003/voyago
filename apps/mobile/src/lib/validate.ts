import type { z } from 'zod';
import { RequestError } from './api-client';

export type FieldErrors = Partial<Record<string, string>>;

export type Validation<T> = { data: T; errors: null } | { data: null; errors: FieldErrors };

/** Checks a form with the same schema the API uses. Keeps the first problem for each field. */
export function validate<T extends z.ZodType>(schema: T, values: unknown): Validation<z.output<T>> {
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data, errors: null };
  return {
    data: null,
    errors: firstPerField(
      result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    ),
  };
}

/** Splits a failed request into messages for fields and one for the form. */
export function describeError(error: unknown): { fields: FieldErrors; form: string | null } {
  if (!error) return { fields: {}, form: null };
  if (!(error instanceof RequestError)) {
    return { fields: {}, form: 'Something went wrong. Try again.' };
  }
  const fields = firstPerField(error.details);
  return { fields, form: error.details.length > 0 ? null : error.message };
}

function firstPerField(problems: { field: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const { field, message } of problems) errors[field] ??= message;
  return errors;
}
